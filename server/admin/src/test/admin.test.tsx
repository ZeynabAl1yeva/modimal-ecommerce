import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
  act,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "../App";
import { ImageEditor } from "../components/ImageEditor";
import { VideoEditor } from "../components/VideoEditor";
import { previewPricing } from "../utils/pricing";
import { ToastProvider } from "../components/UI";
import {
  editorSchema,
  newDraft,
  toDraft,
  toPayload,
  slugify,
} from "../utils/catalog";
import { api, allTaxonomy, client } from "../services/api";
import type { Product } from "../types";
import type { Bundle } from "../types";
import { bundleFormSchema } from "../pages/BundleEditor";
vi.mock("../services/api", () => ({
  api: vi.fn(),
  allTaxonomy: vi.fn(),
  client: { post: vi.fn() },
  setCsrf: vi.fn(),
  message: (e: Error) => e.message || "Request failed",
}));
const user = {
  name: "Test Admin",
  email: "admin@example.com",
  role: "admin",
  id: "1",
};
const category = {
  _id: "cat1",
  name: "Tops",
  slug: "tops",
  description: "Tops",
  productsCount: 1,
};
const collection = {
  _id: "col1",
  name: "Modiweek",
  slug: "modiweek",
  description: "Weekly",
  items: [
    { name: "Sunday", slug: "sunday", image: "", headerImage: "" },
    { name: "Monday", slug: "monday", image: "", headerImage: "" },
  ],
  productsCount: 1,
};
const product: Product = {
  _id: "507f1f77bcf86cd799439011",
  id: "MOD-100",
  name: "Linen top",
  subtitle: "Versatile Wrap Blouse",
  slug: "linen-top",
  description: "A linen top",
  price: 25,
  currency: "USD",
  category: "tops",
  collections: ["modiweek"],
  modiweekDays: ["sunday"],
  images: ["/images/test.png", "/images/second.png"],
  colors: ["Sage"],
  colorOptions: [{ name: "Sage", hex: "#8A9A80" }],
  sizes: ["M"],
  inStock: true,
  stockQuantity: 3,
  material: "Linen",
  careInstructions: "Cold wash",
  fitting: "Relaxed",
  productDetailsDescription: "Linen construction.\nReinforced seams.",
  productDetails: ["One detail"],
  shippingAndReturns: "30 days",
  isBestSeller: false,
  isNew: true,
};
const envelope = (data: unknown) => ({
  success: true,
  data,
  pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
});
// Preload the lazy dashboard so login assertions do not race cold Recharts/module loading.
beforeAll(async () => {
  await import("../pages/Dashboard");
}, 30000);
let authenticated = true;
beforeEach(() => {
  authenticated = true;
  window.history.replaceState({}, "", "/");
  vi.mocked(allTaxonomy).mockImplementation(async (kind) =>
    kind === "categories" ? [category] : [collection],
  );
  vi.mocked(api).mockImplementation(async (path, method = "GET") => {
    if (path === "/auth/me") {
      if (!authenticated)
        throw Object.assign(new Error("Session expired"), {
          isAxiosError: true,
          response: { status: 401 },
        });
      return envelope({
        user,
        csrfToken: "test-csrf",
        expiresAt: Date.now() + 1800000,
      }) as never;
    }
    if (path === "/auth/login")
      return envelope({
        user,
        csrfToken: "test-csrf",
        expiresAt: Date.now() + 1800000,
      }) as never;
    if (path === "/auth/logout") return envelope({}) as never;
    if (path === "/dashboard/stats")
      return envelope({
        totalProducts: 1,
        totalCategories: 1,
        totalCollections: 1,
        totalUsers: 1,
        inStockProducts: 1,
        outOfStockProducts: 0,
        lowStockProducts: 1,
        newProducts: 1,
        bestSellerProducts: 0,
        lowStockThreshold: 5,
        inventory: [{ name: "Available", count: 1 }],
        categoryDistribution: [{ name: "Tops", count: 1 }],
      }) as never;
    if (path.startsWith("/products/507f1f77bcf86cd799439011"))
      return envelope(method === "DELETE" ? {} : product) as never;
    if (path.startsWith("/products"))
      return envelope(method === "GET" ? [product] : product) as never;
    if (path.startsWith("/categories")) return envelope([category]) as never;
    if (path.startsWith("/collections")) return envelope([collection]) as never;
    if (path.startsWith("/users")) return envelope([user]) as never;
    if (path.startsWith("/uploads"))
      return envelope([
        {
          id: "test.png",
          filename: "test.png",
          url: "/images/test.png",
          size: 500,
          referenced: false,
        },
      ]) as never;
    throw new Error("Unexpected route " + path);
  });
});
function mount(path = "/") {
  window.history.replaceState({}, "", path);
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={cache}>
      <App />
    </QueryClientProvider>,
  );
}
describe("authentication and routes", () => {
  it("protects private pages when signed out", async () => {
    authenticated = false;
    mount("/products");
    expect(
      await screen.findByRole("heading", { name: "Welcome back." }),
    ).toBeInTheDocument();
  });
  it("logs in through the admin endpoint", async () => {
    authenticated = false;
    mount("/login");
    await userEvent.type(
      screen.getByLabelText("Email address"),
      "admin@example.com",
    );
    await userEvent.type(screen.getByLabelText("Password"), "secret");
    await userEvent.click(
      screen.getByRole("button", { name: /Sign in to your workspace/ }),
    );
    expect(
      await screen.findByRole("heading", { name: "Welcome back, Test." }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/auth/login", "POST", {
      email: "admin@example.com",
      password: "secret",
    });
  });
  it("session expiration returns to login", async () => {
    mount("/products");
    await screen.findByRole("heading", { name: "Products" });
    window.dispatchEvent(new Event("session-expired"));
    expect(
      await screen.findByRole("heading", { name: "Welcome back." }),
    ).toBeInTheDocument();
  });
  it("signs out through a protected POST", async () => {
    mount("/users");
    await screen.findByRole("heading", { name: "Users" });
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Welcome back." }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledWith("/auth/logout", "POST", {});
  });
  it("users page displays backend role and no password field", async () => {
    mount("/users");
    expect(await screen.findByText("admin@example.com")).toBeInTheDocument();
    expect(screen.queryByText("passwordHash")).not.toBeInTheDocument();
  });
});
describe("catalog interfaces", () => {
  it("lists and filters products with a query request", async () => {
    mount("/products");
    await screen.findByText("Linen top");
    await userEvent.type(
      screen.getByPlaceholderText("Search products…"),
      "linen",
    );
    await waitFor(() =>
      expect(
        vi
          .mocked(api)
          .mock.calls.some(([path]) => path.includes("search=linen")),
      ).toBe(true),
    );
  });
  it("confirms before deleting a product", async () => {
    mount("/products");
    await screen.findByText("Linen top");
    await userEvent.click(screen.getByLabelText("Delete Linen top"));
    expect(
      screen.getByRole("dialog", { name: "Archive color?" }),
    ).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith(
      "/products/507f1f77bcf86cd799439011",
      "DELETE",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Archive color" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/507f1f77bcf86cd799439011",
        "DELETE",
      ),
    );
  });
  it("duplicates through the backend", async () => {
    mount("/products");
    await screen.findByText("Linen top");
    await userEvent.click(screen.getByLabelText("Duplicate Linen top"));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/507f1f77bcf86cd799439011/duplicate",
        "POST",
      ),
    );
  });
  it("loads editable swatches and existing details, submits a clean product payload", async () => {
    mount("/products/507f1f77bcf86cd799439011");
    expect(await screen.findByDisplayValue("Linen top")).toBeInTheDocument();
    expect(screen.getByLabelText("Color 1 hex")).toHaveValue("#8A9A80");
    expect(screen.getByLabelText("MongoDB ID")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("MongoDB ID")).toHaveValue(product._id);
    expect(screen.getByLabelText("Product Subtitle")).toHaveValue(
      "Versatile Wrap Blouse",
    );
    fireEvent.change(screen.getByLabelText("Product Subtitle"), {
      target: { value: "Everyday Linen Wrap" },
    });
    expect(screen.getByLabelText("Product Details")).toHaveValue(
      product.productDetailsDescription,
    );
    fireEvent.change(screen.getByLabelText("Product Details"), {
      target: { value: "Edited construction.\nHand-finished seams." },
    });
    await userEvent.clear(screen.getByLabelText("Original price (USD)"));
    await userEvent.type(screen.getByLabelText("Original price (USD)"), "35");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save product" })[0],
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/507f1f77bcf86cd799439011",
        "PATCH",
        expect.objectContaining({
          price: 35,
          subtitle: "Everyday Linen Wrap",
          description: product.description,
          colors: [{ name: "Sage", hex: "#8A9A80" }],
          productDetailsDescription:
            "Edited construction.\nHand-finished seams.",
          productDetails: ["One detail"],
        }),
      ),
    );
    const calls = vi.mocked(api).mock.calls.filter((c) => c[1] === "PATCH");
    expect(calls[0][2]).not.toHaveProperty("_id");
    expect(calls[0][2]).not.toHaveProperty("colorOptions");
  });
  it("new product form validates required information", async () => {
    mount("/products/new");
    await screen.findByRole("heading", { name: "Add a product" });
    const subtitle = screen.getByLabelText("Product Subtitle");
    expect(subtitle).toHaveValue("");
    expect(subtitle).not.toBeRequired();
    expect(subtitle).toHaveAttribute(
      "placeholder",
      "e.g. Versatile Wrap Blouse",
    );
    const inputs = Array.from(
      subtitle.closest("section")!.querySelectorAll("input,textarea"),
    );
    expect(inputs.indexOf(subtitle)).toBe(
      inputs.indexOf(screen.getByLabelText("Product name")) + 1,
    );
    expect(screen.queryByLabelText("MongoDB ID")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Product ID")).not.toBeInTheDocument();
    expect(inputs.indexOf(screen.getByLabelText("Slug"))).toBe(
      inputs.indexOf(subtitle) + 1,
    );
    expect(screen.getByLabelText("Product Details")).toHaveValue("");
    expect(screen.getByLabelText("Product Details")).not.toBeRequired();
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save product" })[0],
    );
    expect(
      await screen.findAllByText("This field is required"),
    ).not.toHaveLength(0);
    expect(api).not.toHaveBeenCalledWith(
      "/products",
      "POST",
      expect.anything(),
    );
  });
  it("supports category create with automatic slug", async () => {
    mount("/categories");
    await screen.findByRole("heading", { name: "Categories" });
    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    await userEvent.type(screen.getByLabelText("Name"), "Blouses & Top");
    expect(screen.getByLabelText("Slug")).toHaveValue("blouses-and-top");
    await userEvent.type(screen.getByLabelText("Description"), "Description");
    await userEvent.click(
      screen.getByRole("button", { name: "Save category" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/categories",
        "POST",
        expect.objectContaining({
          name: "Blouses & Top",
          slug: "blouses-and-top",
        }),
      ),
    );
  });
  it("supports nested collection day reorder and save", async () => {
    mount("/collections");
    await screen.findByText("Weekly");
    await userEvent.click(screen.getByLabelText("Edit Modiweek"));
    expect(screen.getAllByLabelText("Day name")[0]).toHaveValue("Sunday");
    await userEvent.click(screen.getAllByLabelText("Move day down")[0]);
    expect(screen.getAllByLabelText("Day name")[0]).toHaveValue("Monday");
    await userEvent.click(
      screen.getByRole("button", { name: "Save collection" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/collections/col1",
        "PATCH",
        expect.objectContaining({
          items: [
            expect.objectContaining({ slug: "monday" }),
            expect.objectContaining({ slug: "sunday" }),
          ],
        }),
      ),
    );
  });
  it("shows API relationship conflicts clearly", async () => {
    const original = vi.mocked(api).getMockImplementation()!;
    vi.mocked(api).mockImplementation(async (p, m, b) => {
      if (m === "DELETE") throw new Error("Reassign assigned products first");
      return original(p, m, b);
    });
    mount("/categories");
    await screen.findByRole("button", { name: "Delete Tops" });
    await userEvent.click(screen.getByLabelText("Delete Tops"));
    await userEvent.click(
      screen.getByRole("button", { name: "Delete permanently" }),
    );
    expect(
      await screen.findByText("Reassign assigned products first"),
    ).toBeInTheDocument();
  });
});
function renderWidget(node: ReactNode) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      {node}
    </QueryClientProvider>,
  );
}
describe("image editing and uploads", () => {
  it("reorders, selects primary and removes individual images", async () => {
    const changed = vi.fn();
    renderWidget(
      <ImageEditor value={["/a.png", "/b.png"]} onChange={changed} multiple />,
    );
    await userEvent.click(screen.getAllByLabelText("Set primary image")[1]);
    expect(changed).toHaveBeenCalledWith(["/b.png", "/a.png"]);
    await userEvent.click(
      screen.getAllByLabelText("Remove image from record")[0],
    );
    expect(changed).toHaveBeenCalledWith(["/b.png"]);
  });
  it("uploads files with progress and returns backend URLs", async () => {
    vi.mocked(client.post).mockResolvedValue({
      data: { data: [{ url: "/images/upload.png" }] },
    });
    const change = vi.fn();
    const view = renderWidget(
      <ToastProvider>
        <ImageEditor value={[]} onChange={change} multiple />
      </ToastProvider>,
    );
    const input =
      view.container.querySelector<HTMLInputElement>("input[type=file]")!;
    await userEvent.upload(
      input,
      new File(["raster"], "test.png", { type: "image/png" }),
    );
    await waitFor(() =>
      expect(change).toHaveBeenCalledWith(["/images/upload.png"]),
    );
    expect(client.post).toHaveBeenCalledWith(
      "/uploads",
      expect.any(FormData),
      expect.objectContaining({ onUploadProgress: expect.any(Function) }),
    );
  });
  it("rejects oversized files before posting", async () => {
    const view = renderWidget(
      <ToastProvider>
        <ImageEditor value={[]} onChange={() => {}} />
      </ToastProvider>,
    );
    await userEvent.upload(
      view.container.querySelector<HTMLInputElement>("input[type=file]")!,
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png", {
        type: "image/png",
      }),
    );
    expect(await screen.findByText(/no larger than 5 MB/)).toBeInTheDocument();
    expect(client.post).not.toHaveBeenCalled();
  });
});
describe("product validation and backwards compatibility", () => {
  it("normalizes readable slugs", () =>
    expect(slugify("Blouses & Top")).toBe("blouses-and-top"));
  it("does not generate or submit custom product IDs", () => {
    expect(newDraft()).not.toHaveProperty("id");
    expect(toPayload(editorSchema.parse(toDraft(product)))).not.toHaveProperty(
      "id",
    );
  });
  it("converts legacy colors into editable swatches", () => {
    expect(toDraft({ ...product, colorOptions: [] }).colorVariants[0]).toEqual({
      name: "Sage",
      hex: "#808080",
      slug: "sage",
      images: product.images,
    });
  });
  it("serializes only writable product fields", () => {
    const payload = toPayload(editorSchema.parse(toDraft(product)));
    expect(payload).not.toHaveProperty("_id");
    expect(payload).not.toHaveProperty("productDetails", undefined);
    expect(payload.productDetails).toEqual(["One detail"]);
  });
  it("legacy products open with an empty optional description", () => {
    expect(
      toDraft({ ...product, productDetailsDescription: undefined })
        .productDetailsDescription,
    ).toBe("");
  });
  it("description is optional and preserves multiline text without changing detail entries", () => {
    const draft = toDraft(product);
    delete draft.productDetailsDescription;
    expect(editorSchema.safeParse(draft).success).toBe(true);
    draft.productDetailsDescription = "First paragraph.\nSecond paragraph.";
    const payload = toPayload(editorSchema.parse(draft));
    expect(payload.productDetailsDescription).toBe(
      draft.productDetailsDescription,
    );
    expect(payload.productDetails).toEqual(product.productDetails);
    expect(payload).not.toHaveProperty("material");
  });
  it("rejects descriptions exceeding 5000 characters", () => {
    expect(
      editorSchema.safeParse({
        ...toDraft(product),
        productDetailsDescription: "x".repeat(5001),
      }).success,
    ).toBe(false);
  });
  it("loads legacy products without a subtitle as an empty input", () => {
    expect(toDraft({ ...product, subtitle: undefined }).subtitle).toBe("");
  });
  it("subtitle is optional and independent of both product descriptions", () => {
    const draft = toDraft(product);
    delete draft.subtitle;
    expect(editorSchema.safeParse(draft).success).toBe(true);
    draft.subtitle = "Short display subtitle";
    const payload = toPayload(editorSchema.parse(draft));
    expect(payload.subtitle).toBe(draft.subtitle);
    expect(payload.description).toBe(product.description);
    expect(payload.productDetailsDescription).toBe(
      product.productDetailsDescription,
    );
    expect(payload.productDetails).toEqual(product.productDetails);
  });
  it("validates subtitle length", () => {
    expect(
      editorSchema.safeParse({ ...toDraft(product), subtitle: "x".repeat(201) })
        .success,
    ).toBe(false);
  });
  it("zero stock becomes unavailable", () => {
    const d = toDraft(product);
    d.stockQuantity = 0;
    d.inStock = true;
    expect(toPayload(d).inStock).toBe(false);
  });
  it.each([
    { price: 1.001 },
    { stockQuantity: -1 },
    { stockQuantity: 1.5 },
    { category: "" },
    { colorVariants: [] },
    { sizes: [] },
    {
      colorVariants: [
        { name: "Sage", slug: "sage", hex: "bad", images: product.images },
      ],
    },
    { collections: [] },
  ])("rejects invalid editor data %#", (change) => {
    expect(
      editorSchema.safeParse({ ...toDraft(product), ...change }).success,
    ).toBe(false);
  });
});

it("new product retry never requests an undefined product ID", async () => {
  vi.mocked(allTaxonomy).mockRejectedValue(
    new Error("Database temporarily unavailable"),
  );
  const original = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(async (path, method, body) => {
    if (path === "/products/undefined")
      throw new Error("Invalid product request");
    return original(path, method, body);
  });
  mount("/products/new");
  await screen.findByRole("alert");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(allTaxonomy).toHaveBeenCalledTimes(4));
  expect(
    vi.mocked(api).mock.calls.some(([path]) => path === "/products/undefined"),
  ).toBe(false);
});
it.each(["/", "/products", "/categories", "/collections", "/products/new"])(
  "shows a recoverable database outage on %s",
  async (path) => {
    const original = vi.mocked(api).getMockImplementation()!;
    const outage = Object.assign(
      new Error("Database temporarily unavailable"),
      {
        isAxiosError: true,
        response: { status: 503, data: { code: "DB_UNAVAILABLE" } },
      },
    );
    vi.mocked(api).mockImplementation(async (p, m, b) => {
      if (p === "/auth/me") return original(p, m, b);
      throw outage;
    });
    vi.mocked(allTaxonomy).mockRejectedValue(outage);
    mount(path);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Database temporarily unavailable",
    );
    expect(
      screen.queryByRole("heading", { name: "Welcome back." }),
    ).not.toBeInTheDocument();
  },
);
it("session restoration outages are recoverable and do not masquerade as logout", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockRejectedValue(
    Object.assign(new Error("Database temporarily unavailable"), {
      isAxiosError: true,
      response: { status: 503 },
    }),
  );
  mount("/products");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Database temporarily unavailable",
  );
  vi.mocked(api).mockImplementation(original);
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("heading", { name: "Products" }),
  ).toBeInTheDocument();
});

it("restores the server session after a frontend remount without a login request", async () => {
  const first = mount("/products");
  await screen.findByRole("heading", { name: "Products" });
  first.unmount();
  mount("/products");
  await screen.findByRole("heading", { name: "Products" });
  expect(
    vi.mocked(api).mock.calls.filter(([p]) => p === "/auth/me"),
  ).toHaveLength(2);
  expect(vi.mocked(api).mock.calls.some(([p]) => p === "/auth/login")).toBe(
    false,
  );
});

it.each([503, 500, undefined])(
  "automatically recovers session restoration after temporary failure %s",
  async (status) => {
    const original = vi.mocked(api).getMockImplementation()!;
    let attempts = 0;
    vi.mocked(api).mockImplementation(async (path, method, body) => {
      if (path === "/auth/me" && attempts++ === 0)
        throw Object.assign(new Error("Temporary authentication outage"), {
          isAxiosError: true,
          ...(status ? { response: { status } } : {}),
        });
      return original(path, method, body);
    });
    mount("/products");
    await screen.findByRole("alert");
    expect(
      screen.queryByRole("heading", { name: "Welcome back." }),
    ).not.toBeInTheDocument();
    await screen.findByRole("heading", { name: "Products" }, { timeout: 4000 });
    expect(attempts).toBe(2);
  },
);

it("background verification outages preserve unsaved form edits and offer recovery", async () => {
  mount("/products/507f1f77bcf86cd799439011");
  await screen.findByDisplayValue("Linen top");
  await userEvent.type(screen.getByLabelText("Product name"), " unsaved");
  const original = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(async (path, method, body) => {
    if (path === "/auth/me")
      throw Object.assign(new Error("Session verification unavailable"), {
        isAxiosError: true,
        response: { status: 503 },
      });
    return original(path, method, body);
  });
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", { name: "Retry session verification" });
  expect(screen.getByLabelText("Product name")).toHaveValue(
    "Linen top unsaved",
  );
  expect(
    screen.queryByRole("heading", { name: "Welcome back." }),
  ).not.toBeInTheDocument();
});

it("edit drafts contain only their own color and actual product URL slug", () => {
  const grouped = {
    ...product,
    groupSlug: "shared-base",
    defaultColor: "sage",
    colorVariants: [
      {
        name: "Sage",
        slug: "sage",
        hex: "#8A9A80",
        images: product.images,
        productId: product._id,
        productSlug: "shared-base-sage",
      },
      {
        name: "Copper",
        slug: "copper",
        hex: "#B87333",
        images: ["/images/copper.png"],
        productId: "507f1f77bcf86cd799439012",
        productSlug: "shared-base-copper",
      },
    ],
  };
  const draft = toDraft(grouped);
  expect(draft.slug).toBe(product.slug);
  expect(toPayload(draft).colorVariants).toHaveLength(1);
  expect(toPayload(draft).colorVariants[0].productId).toBe(product._id);
});

it("session restoration uses only three bounded automatic retries", async () => {
  vi.useFakeTimers();
  let view: ReturnType<typeof mount> | undefined;
  try {
    vi.mocked(api).mockRejectedValue(
      Object.assign(new Error("Unavailable"), {
        isAxiosError: true,
        response: { status: 503 },
      }),
    );
    view = mount("/products");
    await act(async () => {});
    for (const delay of [1000, 2000, 4000, 60000])
      await act(async () => {
        await vi.advanceTimersByTimeAsync(delay);
      });
    expect(
      vi.mocked(api).mock.calls.filter(([path]) => path === "/auth/me"),
    ).toHaveLength(4);
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Welcome back." }),
    ).not.toBeInTheDocument();
  } finally {
    view?.unmount();
    vi.useRealTimers();
  }
});

it("lists three independent products with their own edit actions and no grouped rows", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  const colors = ["Navy", "Copper", "Black"];
  const rows = colors.map((color, i) => ({
    ...product,
    _id: "507f1f77bcf86cd79943901" + (i + 1),
    name: "Zulu Wrap Dress - " + color,
    defaultColor: color.toLowerCase(),
    stockQuantity: i + 1,
    productGroupId: product._id,
  }));
  vi.mocked(api).mockImplementation(async (path, method, body) =>
    path.startsWith("/products?")
      ? ({
          ...envelope(rows),
          pagination: { page: 1, limit: 20, total: 3, totalPages: 1 },
        } as never)
      : original(path, method, body),
  );
  mount("/products");
  await screen.findByText("Zulu Wrap Dress - Navy");
  for (const p of rows)
    expect(
      screen.getByRole("link", { name: "Edit " + p.name }),
    ).toHaveAttribute("href", "/products/" + p._id);
  expect(screen.getAllByRole("row")).toHaveLength(4);
  expect(document.querySelector("details")).toBeNull();
  expect(
    vi.mocked(api).mock.calls.some(([path]) => path.includes("grouped=")),
  ).toBe(false);
});

it("an invalid edit URL never sends a product lookup", async () => {
  mount("/products/undefined");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Invalid product ID",
  );
  expect(
    vi.mocked(api).mock.calls.some(([path]) => path === "/products/undefined"),
  ).toBe(false);
});

it("creates three colors through one completed product form and one POST", async () => {
  mount("/products/new");
  await screen.findByRole("heading", { name: "Add a product" });
  for (const [label, value] of [
    ["Product name", "Zulu Wrap Dress"],
    ["Description", "A dress description"],
    ["Care instructions", "Cold wash"],
    ["Fitting", "Relaxed"],
    ["Shipping & returns", "30 days"],
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.change(screen.getByLabelText("Original price (USD)"), {
    target: { value: "166" },
  });
  await userEvent.click(
    screen.getByRole("checkbox", { name: "Enable discount" }),
  );
  fireEvent.change(screen.getByLabelText("Discount percentage (%)"), {
    target: { value: "20" },
  });
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("132.80");
  fireEvent.change(screen.getByLabelText("Category"), {
    target: { value: "tops" },
  });
  fireEvent.change(screen.getByLabelText("Product detail 1"), {
    target: { value: "One detail" },
  });
  await userEvent.click(screen.getByRole("checkbox", { name: "Modiweek" }));
  await userEvent.click(screen.getByRole("button", { name: "M" }));
  for (let i = 0; i < 3; i++) {
    if (i)
      await userEvent.click(screen.getByRole("button", { name: "Add color" }));
    fireEvent.change(screen.getByLabelText("Color " + (i + 1) + " name"), {
      target: { value: ["Navy", "Copper", "Black"][i] },
    });
    await userEvent.click(
      screen.getAllByRole("button", { name: /^Media library$/ })[i],
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Choose from media library",
    });
    await userEvent.click(
      await within(dialog).findByRole("button", { name: /test.png/ }),
    );
  }
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products",
      "POST",
      expect.objectContaining({
        name: "Zulu Wrap Dress",
        price: 166,
        discountEnabled: true,
        discountPercentage: 20,
        creationKey: expect.any(String),
        colorVariants: [
          expect.objectContaining({
            name: "Navy",
            slug: "navy",
            images: ["/images/test.png"],
          }),
          expect.objectContaining({
            name: "Copper",
            slug: "copper",
            images: ["/images/test.png"],
          }),
          expect.objectContaining({
            name: "Black",
            slug: "black",
            images: ["/images/test.png"],
          }),
        ],
      }),
    ),
  );
});

it("reorders a color gallery without losing existing images or detail entries", async () => {
  mount("/products/507f1f77bcf86cd799439011");
  await screen.findByDisplayValue("Linen top");
  await userEvent.click(
    screen.getAllByRole("button", { name: "Set primary image" })[1],
  );
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/507f1f77bcf86cd799439011",
      "PATCH",
      expect.objectContaining({
        defaultColor: "sage",
        images: ["/images/second.png", "/images/test.png"],
        productDetails: ["One detail"],
        colorVariants: [
          expect.objectContaining({
            images: ["/images/second.png", "/images/test.png"],
          }),
        ],
      }),
    ),
  );
});
it("edits only the selected color product and uses the explicit action for a new sibling", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  const own = {
    name: "Sage",
    slug: "sage",
    hex: "#8A9A80",
    images: product.images,
    productId: product._id,
    productSlug: product.slug,
  };
  const other = {
    name: "Copper",
    slug: "copper",
    hex: "#B87333",
    images: ["/images/test.png"],
    productId: "507f1f77bcf86cd799439012",
    productSlug: "linen-copper",
  };
  const source = {
    ...product,
    productGroupId: product._id,
    defaultColor: "sage",
    colorVariants: [own, other],
  };
  const added = {
    ...source,
    _id: other.productId,
    name: "Linen top - Copper",
    slug: other.productSlug,
    defaultColor: "copper",
  };
  vi.mocked(api).mockImplementation(async (path, method, body) => {
    if (path === "/products/" + product._id + "/colors")
      return envelope(added) as never;
    if (path === "/products/" + product._id) return envelope(source) as never;
    if (path === "/products/" + other.productId)
      return envelope(added) as never;
    return original(path, method, body);
  });
  mount("/products/" + product._id);
  await screen.findByDisplayValue("Linen top");
  expect(screen.queryByLabelText("Color 2 name")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Add color" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Remove color" }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Original price (USD)"), {
    target: { value: "199" },
  });
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/" + product._id,
      "PATCH",
      expect.objectContaining({
        price: 199,
        colorVariants: [expect.objectContaining({ productId: product._id })],
      }),
    ),
  );
  expect(
    vi
      .mocked(api)
      .mock.calls.some(
        ([path, method]) =>
          method === "PATCH" && path !== "/products/" + product._id,
      ),
  ).toBe(false);
});

it("explicit add-related-color submits one creation request and no sibling updates", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  const own = {
    name: "Sage",
    slug: "sage",
    hex: "#8A9A80",
    images: product.images,
    productId: product._id,
    productSlug: product.slug,
  };
  const source = {
    ...product,
    productGroupId: product._id,
    defaultColor: "sage",
    colorVariants: [own],
  };
  const added = { ...source, _id: "507f1f77bcf86cd799439012" };
  vi.mocked(api).mockImplementation(async (path, method, body) => {
    if (path === "/products/" + product._id + "/colors")
      return envelope(added) as never;
    if (
      path === "/products/" + product._id ||
      path === "/products/" + added._id
    )
      return envelope(source) as never;
    return original(path, method, body);
  });
  mount("/products/" + product._id);
  await screen.findByDisplayValue("Linen top");
  await userEvent.click(
    screen.getByRole("button", { name: "Add related color" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Add related color",
  });
  fireEvent.change(within(dialog).getByLabelText("New color name"), {
    target: { value: "Copper" },
  });
  await userEvent.click(
    within(dialog).getByRole("button", { name: /^Media library$/ }),
  );
  const picker = await screen.findByRole("dialog", {
    name: "Choose from media library",
  });
  await userEvent.click(
    await within(picker).findByRole("button", { name: /test.png/ }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Create color product" }),
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/" + product._id + "/colors",
      "POST",
      expect.objectContaining({
        name: "Copper",
        slug: "copper",
        images: ["/images/test.png"],
        creationKey: expect.any(String),
      }),
    ),
  );
  expect(
    vi.mocked(api).mock.calls.some(([, method]) => method === "PATCH"),
  ).toBe(false);
});

it("rejects duplicate color slugs and invalid defaults in the editor", () => {
  const draft = toDraft(product);
  const duplicate = { ...draft.colorVariants[0], name: "Other name" };
  expect(
    editorSchema.safeParse({
      ...draft,
      colorVariants: [draft.colorVariants[0], duplicate],
    }).success,
  ).toBe(false);
  expect(
    editorSchema.safeParse({ ...draft, defaultColor: "absent" }).success,
  ).toBe(false);
});
it("converts legacy productImages-only galleries without discarding image URLs", () => {
  const draft = toDraft({
    ...product,
    images: [],
    productImages: ["/images/old.png"],
  });
  expect(draft.colorVariants[0].images).toEqual(["/images/old.png"]);
  expect(toPayload(editorSchema.parse(draft)).images).toEqual([
    "/images/old.png",
  ]);
});

it("edits a saved color name, custom slug and HEX without losing its gallery", async () => {
  mount("/products/507f1f77bcf86cd799439011");
  await screen.findByDisplayValue("Linen top");
  await userEvent.clear(screen.getByLabelText("Color 1 name"));
  await userEvent.type(screen.getByLabelText("Color 1 name"), "Forest Sage");
  await userEvent.clear(screen.getByLabelText("Color 1 slug"));
  await userEvent.type(screen.getByLabelText("Color 1 slug"), "sage-edit");
  fireEvent.change(screen.getByLabelText("Color 1 hex"), {
    target: { value: "#445544" },
  });
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/507f1f77bcf86cd799439011",
      "PATCH",
      expect.objectContaining({
        defaultColor: "sage-edit",
        colorVariants: [
          {
            name: "Forest Sage",
            slug: "sage-edit",
            hex: "#445544",
            images: product.images,
          },
        ],
      }),
    ),
  );
});

it("uses MongoDB _id for product edit links even when a legacy alias exists", async () => {
  mount("/products");
  await screen.findByText("Linen top");
  expect(screen.getByRole("link", { name: "Edit Linen top" })).toHaveAttribute(
    "href",
    "/products/" + product._id,
  );
});

function relatedProductFixtures(images: string[] = ["/images/copper-own.png"]) {
  const source = {
    ...product,
    name: "Zulu Wrap Dress - Navy",
    productGroupId: product._id,
    defaultColor: "navy",
  };
  const copper = {
    ...product,
    _id: "507f1f77bcf86cd799439012",
    name: "Zulu Wrap Dress - Copper",
    slug: "zulu-copper",
    price: 199,
    category: "dresses",
    collections: ["occasion-wear"],
    modiweekDays: [],
    stockQuantity: 17,
    defaultColor: "copper",
    productGroupId: product._id,
    images,
    colors: ["Copper"],
    colorOptions: [{ name: "Copper", hex: "#B87333" }],
    productDetailsDescription: "Copper-specific details",
    productDetails: ["Copper detail one", "Copper detail two"],
  };
  const variants = [
    {
      name: "Navy",
      slug: "navy",
      hex: "#001144",
      productName: source.name,
      productId: source._id,
      productSlug: source.slug,
      images: source.images,
    },
    {
      name: "Copper",
      slug: "copper",
      hex: "#B87333",
      productName: copper.name,
      productId: copper._id,
      productSlug: copper.slug,
      images,
    },
  ];
  return {
    source: { ...source, colorVariants: variants },
    copper: { ...copper, colorVariants: variants },
  };
}
function mockRelatedProducts(fixtures = relatedProductFixtures()) {
  const original = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(async (path, method, body) => {
    if (
      path === "/products/" + fixtures.source._id ||
      path === "/products/" + fixtures.source.id
    )
      return envelope(fixtures.source) as never;
    if (path === "/products/" + fixtures.copper._id)
      return envelope(fixtures.copper) as never;
    return original(path, method, body);
  });
  vi.mocked(allTaxonomy).mockImplementation(async (kind) =>
    kind === "categories"
      ? [
          category,
          { ...category, _id: "cat2", name: "Dresses", slug: "dresses" },
        ]
      : [
          collection,
          {
            ...collection,
            _id: "col2",
            name: "Occasion Wear",
            slug: "occasion-wear",
            items: [],
          },
        ],
  );
  return fixtures;
}
it("related cards use the sibling's actual name, thumbnail, HEX and ID and exclude self even on a legacy edit URL", async () => {
  const { source, copper } = mockRelatedProducts();
  mount("/products/" + source.id);
  const section = await screen.findByRole("region", {
    name: "Related Products",
  });
  expect(
    within(section).getByText("Explore other colors of this product."),
  ).toBeInTheDocument();
  const card = within(section).getByRole("link", {
    name: "Edit " + copper.name,
  });
  expect(card).toHaveAttribute("href", "/products/" + copper._id);
  const thumbnail = within(card).getByRole("img", { name: copper.name });
  expect(thumbnail).toHaveAttribute("src", copper.images[0]);
  expect(thumbnail).toHaveAttribute("width", "56");
  expect(thumbnail).toHaveAttribute("height", "72");
  expect(within(card).getByText("Copper")).toBeInTheDocument();
  expect(
    within(card).getByRole("img", { name: "Copper color #B87333" }),
  ).toHaveStyle({ backgroundColor: "#B87333" });
  expect(
    within(section).queryByRole("link", { name: "Edit " + source.name }),
  ).not.toBeInTheDocument();
  expect(within(section).getAllByRole("link")).toHaveLength(1);
  expect(
    within(section).getByText(
      "Changes apply only to the current product. Related products keep their own data.",
    ),
  ).toBeInTheDocument();
});
it("related-card navigation reloads the selected document's complete independent form", async () => {
  const { source, copper } = mockRelatedProducts();
  mount("/products/" + source._id);
  await screen.findByDisplayValue(source.name);
  await userEvent.click(
    screen.getByRole("link", { name: "Edit " + copper.name }),
  );
  await screen.findByDisplayValue(copper.name);
  expect(window.location.pathname).toBe("/products/" + copper._id);
  expect(screen.getByLabelText("Original price (USD)")).toHaveValue(
    copper.price,
  );
  expect(screen.getByLabelText("Category")).toHaveValue(copper.category);
  expect(screen.getByRole("checkbox", { name: "Occasion Wear" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Modiweek" })).not.toBeChecked();
  expect(screen.getByLabelText("Stock quantity")).toHaveValue(
    copper.stockQuantity,
  );
  expect(screen.getByLabelText("Product Details")).toHaveValue(
    copper.productDetailsDescription,
  );
  expect(screen.getByLabelText("Product detail 1")).toHaveValue(
    copper.productDetails[0],
  );
  expect(screen.getByLabelText("Product detail 2")).toHaveValue(
    copper.productDetails[1],
  );
  expect(screen.getByRole("img", { name: "Selected image 1" })).toHaveAttribute(
    "src",
    copper.images[0],
  );
  expect(
    vi.mocked(api).mock.calls.some(([, method]) => method === "PATCH"),
  ).toBe(false);
});
it("unsaved edits require confirmation before related navigation and cancellation keeps the draft", async () => {
  const { source, copper } = mockRelatedProducts();
  mount("/products/" + source._id);
  await screen.findByDisplayValue(source.name);
  await userEvent.type(screen.getByLabelText("Description"), " unsaved");
  await userEvent.click(
    screen.getByRole("link", { name: "Edit " + copper.name }),
  );
  let dialog = await screen.findByRole("dialog", {
    name: "Discard unsaved changes?",
  });
  expect(window.location.pathname).toBe("/products/" + source._id);
  expect(
    vi
      .mocked(api)
      .mock.calls.some(([path]) => path === "/products/" + copper._id),
  ).toBe(false);
  await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.getByLabelText("Description")).toHaveValue(
    source.description + " unsaved",
  );
  await userEvent.click(
    screen.getByRole("link", { name: "Edit " + copper.name }),
  );
  dialog = await screen.findByRole("dialog", {
    name: "Discard unsaved changes?",
  });
  await userEvent.click(
    within(dialog).getByRole("button", {
      name: "Discard changes and continue",
    }),
  );
  await screen.findByDisplayValue(copper.name);
  expect(screen.getByLabelText("Description")).toHaveValue(copper.description);
  expect(
    vi.mocked(api).mock.calls.some(([, method]) => method === "PATCH"),
  ).toBe(false);
});
it.each([{ images: [] as string[] }, { images: ["/images/broken.png"] }])(
  "missing and failed related images use the thumbnail placeholder: %s",
  async ({ images }) => {
    const { source, copper } = mockRelatedProducts(
      relatedProductFixtures(images),
    );
    mount("/products/" + source._id);
    const card = await screen.findByRole("link", {
      name: "Edit " + copper.name,
    });
    if (images.length)
      fireEvent.error(within(card).getByRole("img", { name: copper.name }));
    expect(
      within(card).getByRole("img", { name: "No image for " + copper.name }),
    ).toBeInTheDocument();
  },
);
it("related empty state remains compact and retains the existing add-related-color action", async () => {
  const fixtures = relatedProductFixtures();
  fixtures.source.colorVariants = [fixtures.source.colorVariants[0]];
  mockRelatedProducts(fixtures);
  mount("/products/" + fixtures.source._id);
  const section = await screen.findByRole("region", {
    name: "Related Products",
  });
  expect(
    within(section).getByText("No related products yet."),
  ).toBeInTheDocument();
  expect(
    within(section).getByRole("button", { name: "Add related color" }),
  ).toBeEnabled();
  expect(within(section).queryByRole("link")).not.toBeInTheDocument();
  await userEvent.click(
    within(section).getByRole("button", { name: "Add related color" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Add related color" }),
  ).toBeInTheDocument();
});
it.each(["/products/new", "/products/507f1f77bcf86cd799439011"])(
  "Material is removed from %s while the other detail fields remain separate",
  async (path) => {
    mount(path);
    await screen.findByLabelText("Product name");
    expect(screen.queryByLabelText("Material")).not.toBeInTheDocument();
    for (const label of [
      "Care instructions",
      "Fitting",
      "Shipping & returns",
      "Product Details",
      "Product detail 1",
    ])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    const draft = toDraft(product);
    expect(draft).not.toHaveProperty("material");
    expect(newDraft()).not.toHaveProperty("material");
    expect(toPayload(editorSchema.parse(draft))).not.toHaveProperty("material");
  },
);

it("discount preview updates immediately and disabling removes it without changing the original price", async () => {
  mount("/products/" + product._id);
  await screen.findByDisplayValue(product.name);
  expect(
    screen.getByRole("checkbox", { name: "Enable discount" }),
  ).not.toBeChecked();
  expect(
    screen.queryByLabelText("Discount percentage (%)"),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Original price (USD)"), {
    target: { value: "160" },
  });
  await userEvent.click(
    screen.getByRole("checkbox", { name: "Enable discount" }),
  );
  fireEvent.change(screen.getByLabelText("Discount percentage (%)"), {
    target: { value: "20" },
  });
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("128.00");
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveAttribute(
    "readonly",
  );
  expect(screen.getByText("$32.00")).toBeInTheDocument();
  expect(screen.getByText("-20%")).toBeInTheDocument();
  expect(screen.getByText("$160.00").tagName).toBe("DEL");
  fireEvent.change(screen.getByLabelText("Original price (USD)"), {
    target: { value: "200" },
  });
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("160.00");
  fireEvent.change(screen.getByLabelText("Discount percentage (%)"), {
    target: { value: "100" },
  });
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("0.00");
  expect(screen.getByText("$0.00")).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("checkbox", { name: "Enable discount" }),
  );
  expect(
    screen.queryByLabelText("Discount percentage (%)"),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText("Discounted price (USD)"),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText("Original price (USD)")).toHaveValue(200);
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/" + product._id,
      "PATCH",
      expect.objectContaining({
        price: 200,
        discountEnabled: false,
        discountPercentage: 0,
      }),
    ),
  );
});
it("edit restores discount configuration and submits only original price and editable configuration", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  const sale = {
    ...product,
    price: 160,
    discountEnabled: true,
    discountPercentage: 20,
    discountedPrice: 128,
    finalPrice: 128,
    discountAmount: 32,
  };
  vi.mocked(api).mockImplementation(async (path, method, body) =>
    path === "/products/" + product._id
      ? (envelope(sale) as never)
      : original(path, method, body),
  );
  mount("/products/" + product._id);
  await screen.findByDisplayValue(product.name);
  expect(
    screen.getByRole("checkbox", { name: "Enable discount" }),
  ).toBeChecked();
  expect(screen.getByLabelText("Discount percentage (%)")).toHaveValue(20);
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("128.00");
  fireEvent.change(screen.getByLabelText("Discount percentage (%)"), {
    target: { value: "15" },
  });
  expect(screen.getByLabelText("Discounted price (USD)")).toHaveValue("136.00");
  await userEvent.click(
    screen.getAllByRole("button", { name: "Save product" })[0],
  );
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/products/" + product._id,
      "PATCH",
      expect.objectContaining({
        price: 160,
        discountEnabled: true,
        discountPercentage: 15,
      }),
    ),
  );
  const payload = vi
    .mocked(api)
    .mock.calls.find(
      ([path, method]) =>
        path === "/products/" + product._id && method === "PATCH",
    )![2] as Record<string, unknown>;
  for (const field of [
    "discountedPrice",
    "finalPrice",
    "discountAmount",
    "originalPrice",
  ])
    expect(payload).not.toHaveProperty(field);
});
it("product list presents final price, crossed-out original and sale badge in the existing price column", async () => {
  const original = vi.mocked(api).getMockImplementation()!;
  const rows = [
    {
      ...product,
      name: "Normal Top",
      price: 160,
      discountEnabled: false,
      discountPercentage: 0,
      discountedPrice: null,
      finalPrice: 160,
      discountAmount: 0,
    },
    {
      ...product,
      _id: "507f1f77bcf86cd799439012",
      name: "Sale Top",
      price: 160,
      discountEnabled: true,
      discountPercentage: 20,
      discountedPrice: 128,
      finalPrice: 128,
      discountAmount: 32,
    },
    {
      ...product,
      _id: "507f1f77bcf86cd799439013",
      name: "Free Top",
      price: 160,
      discountEnabled: true,
      discountPercentage: 100,
      discountedPrice: 0,
      finalPrice: 0,
      discountAmount: 160,
    },
  ];
  vi.mocked(api).mockImplementation(async (path, method, body) =>
    path.startsWith("/products?")
      ? (envelope(rows) as never)
      : original(path, method, body),
  );
  mount("/products");
  await screen.findByText("Sale Top");
  const sale = screen.getByText("Sale Top").closest("tr")!;
  expect(within(sale).getByText("$128.00")).toBeInTheDocument();
  expect(within(sale).getByText("$160.00").tagName).toBe("DEL");
  expect(within(sale).getByText("-20%")).toBeInTheDocument();
  expect(
    screen.getByText("Normal Top").closest("tr")!.querySelector("del"),
  ).toBeNull();
  expect(
    within(screen.getByText("Free Top").closest("tr")!).getByText("$0.00"),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Filter discount" }), {
    target: { value: "true" },
  });
  await waitFor(() =>
    expect(
      vi.mocked(api).mock.calls.some(([path]) => path.includes("onSale=true")),
    ).toBe(true),
  );
});
it.each([-1, 101, NaN, Infinity, 0])(
  "frontend rejects invalid active discount %s",
  (discountPercentage) => {
    expect(
      editorSchema.safeParse({
        ...toDraft(product),
        discountEnabled: true,
        discountPercentage,
      }).success,
    ).toBe(false);
  },
);
it("preview uses half-up unit-cent rounding and legacy drafts default to no discount", () => {
  expect(previewPricing(0.29, true, 50)).toEqual({
    finalPrice: 0.15,
    discountAmount: 0.14,
  });
  expect(previewPricing(0.03, true, 50)).toEqual({
    finalPrice: 0.02,
    discountAmount: 0.01,
  });
  expect(previewPricing(160, true, 100)).toEqual({
    finalPrice: 0,
    discountAmount: 160,
  });
  expect(previewPricing(160, true, 0)).toBeNull();
  expect(previewPricing(1.005, true, 20)).toBeNull();
  const legacy = toDraft(product);
  expect(legacy.discountEnabled).toBe(false);
  expect(legacy.discountPercentage).toBe(0);
  expect(toPayload(legacy)).not.toHaveProperty("finalPrice");
});

const bundleFixture: Bundle = {
  _id: "607f1f77bcf86cd799439011",
  name: "Summer Essentials Bundle",
  subtitle: "Everyday essentials",
  slug: "summer-essentials",
  description: "Curated pieces",
  images: ["/images/test.png"],
  price: 220,
  currency: "USD",
  discountEnabled: true,
  discountPercentage: 20,
  discountedPrice: 176,
  finalPrice: 176,
  discountAmount: 44,
  individualOriginalPriceTotal: 50,
  individualFinalPriceTotal: 50,
  totalSavings: -126,
  productCount: 2,
  inStock: true,
  availableQuantity: 3,
  isActive: false,
  products: [
    { productId: product._id, quantity: 1, product },
    {
      productId: "507f1f77bcf86cd799439012",
      quantity: 1,
      product: {
        ...product,
        _id: "507f1f77bcf86cd799439012",
        name: "Linen pants",
      },
    },
  ],
};
function mockBundles(
  extra?: (path: string, method: string, body: unknown) => unknown,
) {
  const previous = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(
    async (path, method = "GET", body, signal) => {
      const result = extra?.(path, method, body);
      if (result !== undefined) return result as never;
      if (path.startsWith("/bundles?") || path === "/bundles")
        return envelope(
          method === "GET" ? [bundleFixture] : bundleFixture,
        ) as never;
      if (path === "/bundles/" + bundleFixture._id)
        return envelope(bundleFixture) as never;
      if (path.startsWith("/products?"))
        return envelope([
          product,
          bundleFixture.products![1].product!,
        ]) as never;
      return previous(path, method, body, signal);
    },
  );
}
describe("bundle management", () => {
  it("lists bundle prices and availability and filters publication before pagination", async () => {
    mockBundles();
    mount("/bundles");
    expect(await screen.findByText(bundleFixture.name)).toBeInTheDocument();
    expect(screen.getByText("$176.00")).toBeInTheDocument();
    expect(screen.getByText("$220.00").tagName).toBe("DEL");
    expect(screen.getByText("3 available")).toBeInTheDocument();
    await userEvent.selectOptions(
      screen.getByLabelText("Filter bundle publication"),
      "false",
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("isActive=false"),
        "GET",
        undefined,
        expect.any(AbortSignal),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Activate" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/bundles/" + bundleFixture._id,
        "PATCH",
        { isActive: true },
      ),
    );
  });
  it("edits bundle quantities, ordering and images without submitting calculated fields", async () => {
    mockBundles();
    mount("/bundles/" + bundleFixture._id);
    await screen.findByDisplayValue(bundleFixture.name);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "individually is cheaper",
    );
    fireEvent.change(screen.getByLabelText("Quantity for Linen top"), {
      target: { value: "2" },
    });
    expect(screen.getByDisplayValue("220")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Move Linen pants up" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Save bundle" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/bundles/" + bundleFixture._id,
        "PATCH",
        expect.objectContaining({
          price: 220,
          products: [
            { productId: "507f1f77bcf86cd799439012", quantity: 1 },
            { productId: product._id, quantity: 2 },
          ],
        }),
      ),
    );
    const sent = vi
      .mocked(api)
      .mock.calls.find(
        ([path, method]) =>
          path === "/bundles/" + bundleFixture._id && method === "PATCH",
      )![2] as Record<string, unknown>;
    expect(sent).not.toHaveProperty("finalPrice");
    expect(sent).not.toHaveProperty("totalSavings");
    expect(sent.images).toEqual(bundleFixture.images);
  });
  it("creates a draft bundle from paginated existing product selection and prevents duplicate selection", async () => {
    mockBundles();
    mount("/bundles/new");
    await screen.findByRole("heading", { name: "Create bundle" });
    await userEvent.type(screen.getByLabelText("Bundle name"), "New capsule");
    await userEvent.type(
      screen.getByLabelText("Bundle description"),
      "A curated capsule",
    );
    fireEvent.change(screen.getByLabelText("Original price (USD)"), {
      target: { value: "40" },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Choose products" }),
    );
    await screen.findByRole("button", { name: "Select Linen top" });
    await userEvent.click(
      screen.getByRole("button", { name: "Select Linen top" }),
    );
    expect(
      screen.getByRole("button", { name: "Select Linen top" }),
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Select Linen pants" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Close products" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Save bundle" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/bundles",
        "POST",
        expect.objectContaining({
          name: "New capsule",
          slug: "new-capsule",
          price: 40,
          isActive: false,
          products: expect.arrayContaining([
            { productId: product._id, quantity: 1 },
          ]),
        }),
      ),
    );
  });
  it("rejects publication without two products and an image", async () => {
    mockBundles();
    mount("/bundles/new");
    await screen.findByRole("heading", { name: "Create bundle" });
    await userEvent.type(screen.getByLabelText("Bundle name"), "Draft");
    await userEvent.type(
      screen.getByLabelText("Bundle description"),
      "Description",
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Published / active" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Save bundle" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "two distinct products and an image",
    );
    expect(api).not.toHaveBeenCalledWith("/bundles", "POST", expect.anything());
  });
  it("loads reverse memberships and saves product membership removals", async () => {
    mockBundles((path, method) =>
      path === "/products/" + product._id && method === "GET"
        ? envelope({ ...product, bundles: [bundleFixture] })
        : undefined,
    );
    mount("/products/" + product._id);
    await screen.findByRole("button", {
      name: "Remove membership " + bundleFixture.name,
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: "Remove membership " + bundleFixture.name,
      }),
    );
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save product" })[0],
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/" + product._id,
        "PATCH",
        expect.objectContaining({ bundleIds: [] }),
      ),
    );
  });
  it("adds membership through searchable bundle selection and sends ObjectIds", async () => {
    mockBundles();
    mount("/products/" + product._id);
    await screen.findByRole("heading", { name: "Edit product" });
    await userEvent.click(
      screen.getByRole("button", { name: "Choose bundles" }),
    );
    await userEvent.type(
      screen.getByPlaceholderText("Search bundles…"),
      "Summer",
    );
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Select " + bundleFixture.name,
      }),
    );
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save product" })[0],
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/" + product._id,
        "PATCH",
        expect.objectContaining({ bundleIds: [bundleFixture._id] }),
      ),
    );
  });
  it("shows explicit per-color membership pickers during creation", async () => {
    mockBundles();
    mount("/products/new");
    await screen.findByRole("heading", { name: "Add a product" });
    expect(
      screen.getByRole("heading", { name: "Bundle Membership" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Add color/ }));
    expect(
      screen.getAllByRole("button", { name: "Choose bundles" }),
    ).toHaveLength(2);
  });
  it("bundle form schema validates discount and duplicate product rules", () => {
    const data = {
      ...bundleFixture,
      products: bundleFixture.products!.map(({ productId, quantity }) => ({
        productId,
        quantity,
      })),
    };
    expect(bundleFormSchema.safeParse(data).success).toBe(true);
    expect(
      bundleFormSchema.safeParse({
        ...data,
        discountEnabled: true,
        discountPercentage: 0,
      }).success,
    ).toBe(false);
    expect(
      bundleFormSchema.safeParse({
        ...data,
        products: [data.products[0], data.products[0]],
      }).success,
    ).toBe(false);
    expect(bundleFormSchema.safeParse({ ...data, price: 1.001 }).success).toBe(
      false,
    );
  });
});

const videoOne = "/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4";
const videoTwo = "/videos/upload-demo-00000000-0000-0000-0000-000000000002.mp4";
const videoMedia = {
  id: videoOne.slice(8),
  filename: videoOne.slice(8),
  originalFilename: "lookbook.mp4",
  url: videoOne,
  mediaType: "video",
  mimeType: "video/mp4",
  size: 81565,
  isPublished: true,
  createdAt: "2026-12-07T08:00:00Z",
  status: "ready",
  referenced: false,
  previewUrl: "/api/admin/uploads/" + videoOne.slice(8) + "/preview",
};
function mockVideos() {
  const previous = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(
    async (path, method = "GET", body, signal) => {
      if (path === "/uploads/config")
        return envelope({ maxVideoSizeMB: 50 }) as never;
      if (path.startsWith("/uploads?")) return envelope([videoMedia]) as never;
      return previous(path, method, body, signal);
    },
  );
}
describe("MP4 media and product videos", () => {
  it("previews, reorders and removes references without calling media deletion", async () => {
    const change = vi.fn();
    renderWidget(
      <VideoEditor value={[videoOne, videoTwo]} onChange={change} />,
    );
    expect(screen.getByLabelText("Product video 1").tagName).toBe("VIDEO");
    await userEvent.click(
      screen.getByRole("button", { name: "Move video 2 earlier" }),
    );
    expect(change).toHaveBeenCalledWith([videoTwo, videoOne]);
    await userEvent.click(
      screen.getByRole("button", { name: "Remove video 1 from record" }),
    );
    expect(change).toHaveBeenCalledWith([videoTwo]);
    expect(api).not.toHaveBeenCalledWith(
      expect.stringContaining("/uploads/"),
      "DELETE",
    );
  });
  it("selects published videos from the paginated existing media library", async () => {
    mockVideos();
    const change = vi.fn();
    renderWidget(<VideoEditor value={[]} onChange={change} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Video library" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Select lookbook.mp4" }),
    );
    expect(change).toHaveBeenCalledWith([videoOne]);
    expect(api).toHaveBeenCalledWith(
      "/uploads?type=video&limit=12&page=1",
      "GET",
      undefined,
      expect.any(AbortSignal),
    );
  });
  it("uploads multipart MP4 with progress and explicit product publication", async () => {
    mockVideos();
    const change = vi.fn();
    vi.mocked(client.post).mockImplementationOnce(
      async (_path, body, config) => {
        (config?.onUploadProgress as (e: unknown) => void)?.({
          loaded: 1,
          total: 2,
        });
        expect(body).toBeInstanceOf(FormData);
        return { data: envelope([videoMedia]) };
      },
    );
    renderWidget(<VideoEditor value={[]} onChange={change} />);
    fireEvent.change(screen.getByLabelText("Upload MP4 videos"), {
      target: {
        files: [new File(["fixture"], "lookbook.mp4", { type: "video/mp4" })],
      },
    });
    await waitFor(() => expect(change).toHaveBeenCalledWith([videoOne]));
    const sent = vi.mocked(client.post).mock.calls.at(-1)!;
    expect(sent[0]).toBe("/uploads/videos");
    expect((sent[1] as FormData).get("isPublished")).toBe("true");
    expect((sent[1] as FormData).getAll("videos")).toHaveLength(1);
  });
  it("standalone uploads default to private and respect configured size validation", async () => {
    mockVideos();
    vi.mocked(client.post).mockResolvedValueOnce({
      data: envelope([videoMedia]),
    });
    renderWidget(<VideoEditor standalone value={[]} onChange={() => {}} />);
    expect(
      screen.getByRole("checkbox", {
        name: "Publish uploaded videos for storefront use",
      }),
    ).not.toBeChecked();
    fireEvent.change(screen.getByLabelText("Upload MP4 videos"), {
      target: {
        files: [new File(["fixture"], "lookbook.mp4", { type: "video/mp4" })],
      },
    });
    await waitFor(() => expect(client.post).toHaveBeenCalled());
    const body = vi.mocked(client.post).mock.calls.at(-1)![1] as FormData;
    expect(body.get("isPublished")).toBe("false");
  });
  it("rejects wrong MIME or extension before submitting an upload", async () => {
    renderWidget(
      <ToastProvider>
        <VideoEditor value={[]} onChange={() => {}} />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText("Upload MP4 videos"), {
      target: {
        files: [
          new File(["exe"], "unsafe.mp4", { type: "application/octet-stream" }),
        ],
      },
    });
    expect(
      await screen.findByText("Choose up to 4 MP4 videos with type video/mp4"),
    ).toBeInTheDocument();
    expect(client.post).not.toHaveBeenCalled();
  });
  it("loads saved product videos and submits their ordered values", async () => {
    const previous = vi.mocked(api).getMockImplementation()!;
    vi.mocked(api).mockImplementation(
      async (path, method = "GET", body, signal) =>
        path === "/products/" + product._id && method === "GET"
          ? (envelope({ ...product, videos: [videoOne, videoTwo] }) as never)
          : previous(path, method, body, signal),
    );
    mount("/products/" + product._id);
    await screen.findByRole("heading", { name: "Product Videos" });
    await userEvent.click(
      screen.getByRole("button", { name: "Move video 2 earlier" }),
    );
    await userEvent.click(
      screen.getAllByRole("button", { name: "Save product" })[0],
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/products/" + product._id,
        "PATCH",
        expect.objectContaining({ videos: [videoTwo, videoOne] }),
      ),
    );
  });
  it("media library filters videos and opens HTML5 preview", async () => {
    mockVideos();
    mount("/media");
    await screen.findByText("lookbook.mp4");
    await userEvent.selectOptions(screen.getByLabelText("Media type"), "video");
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("type=video"),
        "GET",
        undefined,
        expect.any(AbortSignal),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(
      await screen.findByRole("dialog", { name: "lookbook.mp4" }),
    ).toContainHTML("<video");
  });
  it("legacy drafts default to an empty videos list", () => {
    expect(newDraft().videos).toEqual([]);
    expect(toDraft(product).videos).toEqual([]);
  });
});

it("video size is checked against server configuration before multipart submission", async () => {
  const previous = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(
    async (path, method = "GET", body, signal) =>
      path === "/uploads/config"
        ? (envelope({ maxVideoSizeMB: 1 }) as never)
        : previous(path, method, body, signal),
  );
  renderWidget(
    <ToastProvider>
      <VideoEditor value={[]} onChange={() => {}} />
    </ToastProvider>,
  );
  const file = new File(["small"], "large.mp4", { type: "video/mp4" });
  Object.defineProperty(file, "size", { value: 1024 * 1024 + 1 });
  fireEvent.change(screen.getByLabelText("Upload MP4 videos"), {
    target: { files: [file] },
  });
  expect(
    await screen.findByText("Each video must be no larger than 1 MB"),
  ).toBeInTheDocument();
  expect(client.post).not.toHaveBeenCalled();
});
