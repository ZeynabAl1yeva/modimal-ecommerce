import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Package,
  Layers,
  FolderHeart,
  Users,
  ArrowUpRight,
  Plus,
  ArrowRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { api, message } from "../services/api";
import type { Stats, Product } from "../types";
import { Loading, ErrorState, Empty } from "../components/UI";
import { useSession } from "../hooks/useSession";
export function Dashboard() {
  const stats = useQuery({
      queryKey: ["stats"],
      queryFn: ({ signal }) =>
        api<Stats>("/dashboard/stats", "GET", undefined, signal),
    }),
    recent = useQuery({
      queryKey: ["recent-products"],
      queryFn: ({ signal }) =>
        api<Product[]>(
          "/products?sort=newest&limit=5",
          "GET",
          undefined,
          signal,
        ),
    }),
    { user } = useSession();
  if (stats.isLoading) return <Loading />;
  if (stats.isError)
    return (
      <ErrorState
        text={message(stats.error)}
        retry={() => void stats.refetch()}
      />
    );
  const s = stats.data!.data;
  const cards = [
    ["Total products", s.totalProducts, Package, "products"],
    ["Categories", s.totalCategories, Layers, "categories"],
    ["Collections", s.totalCollections, FolderHeart, "collections"],
    ["Registered users", s.totalUsers, Users, "users"],
  ] as const;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR STORE AT A GLANCE</span>
          <h1>Welcome back, {user?.name.split(" ")[0]}.</h1>
          <p>A clear view of your catalog. Room for your next idea.</p>
        </div>
        <Link className="btn" to="/products/new">
          <Plus size={17} />
          Add product
        </Link>
      </div>
      <div className="stat-grid">
        {cards.map(([label, count, Icon, to]) => (
          <Link to={"/" + to} className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={19} />
            </div>
            <strong>{count.toLocaleString()}</strong>
            <small>
              View {to}
              <ArrowUpRight size={14} />
            </small>
          </Link>
        ))}
      </div>
      <div className="inventory-strip">
        <div>
          <span className="status-dot" />
          In stock<strong>{s.inStockProducts}</strong>
        </div>
        <div>
          <span className="status-dot gray" />
          Out of stock<strong>{s.outOfStockProducts}</strong>
        </div>
        <div>
          <span className="status-dot amber" />
          Low stock (1–{s.lowStockThreshold})
          <strong>{s.lowStockProducts}</strong>
        </div>
        <div>
          New arrivals<strong>{s.newProducts}</strong>
        </div>
        <div>
          Best sellers<strong>{s.bestSellerProducts}</strong>
        </div>
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Inventory overview</h2>
              <p>Product availability across your catalog</p>
            </div>
            <span className="badge">Live inventory</span>
          </div>
          {s.totalProducts ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={s.inventory} barSize={48}>
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: "#758079", fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={36}
                  />
                  <Tooltip cursor={{ fill: "#f4f5ef" }} />
                  <Bar dataKey="count" fill="#3f6b56" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="Inventory starts here">
              Add your first product to see availability.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Category distribution</h2>
              <p>How your products are organized</p>
            </div>
          </div>
          {s.categoryDistribution.length ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={s.categoryDistribution}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={83}
                    paddingAngle={4}
                  >
                    {s.categoryDistribution.map((_, i) => (
                      <Cell
                        key={i}
                        fill={
                          [
                            "#345a48",
                            "#91a889",
                            "#d5dcc8",
                            "#bdc6b9",
                            "#688776",
                          ][i % 5]
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="chart-legend">
                {s.categoryDistribution.map((c, i) => (
                  <span key={c.name}>
                    <i
                      style={{
                        background: [
                          "#345a48",
                          "#91a889",
                          "#d5dcc8",
                          "#bdc6b9",
                          "#688776",
                        ][i % 5],
                      }}
                    />
                    {c.name}
                    <b>{c.count}</b>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <Empty title="No category data yet" />
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Latest additions</h2>
            <p>The newest pieces in your catalog</p>
          </div>
          <Link className="text-link" to="/products">
            All products
            <ArrowRight size={16} />
          </Link>
        </div>
        {recent.isLoading ? (
          <Loading />
        ) : recent.isError ? (
          <ErrorState
            text={message(recent.error)}
            retry={() => void recent.refetch()}
          />
        ) : recent.data?.data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Inventory</th>
                  <th>Price</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recent.data.data.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="product-cell">
                        <img src={p.images[0]} alt="" />
                        <div>
                          <strong>{p.name}</strong>
                          <small>{p._id}</small>
                        </div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>
                      <span
                        className={"badge " + (!p.inStock ? "neutral" : "")}
                      >
                        {p.inStock
                          ? p.stockQuantity + " available"
                          : "Out of stock"}
                      </span>
                    </td>
                    <td>
                      {new Intl.NumberFormat("en-US", {
                        style: "currency",
                        currency: "USD",
                      }).format(p.price)}
                    </td>
                    <td>
                      <Link className="text-link" to={"/products/" + p._id}>
                        Edit
                        <ArrowUpRight size={14} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="A fresh start for your catalog">
            Create a category and collection, then add your first product.
          </Empty>
        )}
      </section>
    </>
  );
}
