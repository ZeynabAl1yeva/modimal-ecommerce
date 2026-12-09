import { VideoEditor } from "../components/VideoEditor";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { api, message } from "../services/api";
import type { Bundle } from "../types";
import { newDraft, slugify, type Draft } from "../utils/catalog";
import { previewPricing } from "../utils/pricing";
import { Field, Loading, ErrorState, useToast } from "../components/UI";
import { ImageEditor } from "../components/ImageEditor";
import { CatalogPicker } from "../components/CatalogPicker";
import { ProductPrice } from "../components/ProductPrice";
import { ProductPricingFields } from "../components/ProductPricingFields";
export const bundleFormSchema = z
  .object({
    name: z.string().trim().min(1).max(223),
    subtitle: z.string().max(200),
    slug: z
      .string()
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    description: z.string().trim().min(1).max(5000),
    price: z
      .number()
      .min(0)
      .max(100000)
      .refine(
        (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-7,
        "Use at most two decimal places",
      ),
    currency: z.literal("USD"),
    discountEnabled: z.boolean(),
    discountPercentage: z.number().finite().min(0).max(100),
    isActive: z.boolean(),
    images: z.array(z.string()).max(20),
    videos: z.array(z.string()).max(20).optional(),
    products: z
      .array(
        z.object({
          productId: z.string().regex(/^[a-f0-9]{24}$/i),
          quantity: z.number().int().min(1).max(100),
        }),
      )
      .max(100),
  })
  .superRefine((d, c) => {
    if (d.discountEnabled && d.discountPercentage <= 0)
      c.addIssue({
        code: "custom",
        message: "Enabled discounts must be greater than 0%",
        path: ["discountPercentage"],
      });
    if (d.isActive && (d.products.length < 2 || !d.images.length))
      c.addIssue({
        code: "custom",
        message: "An active bundle needs two distinct products and an image",
        path: ["products"],
      });
    if (new Set(d.products.map((p) => p.productId)).size !== d.products.length)
      c.addIssue({
        code: "custom",
        message: "Duplicate product selection",
        path: ["products"],
      });
  });
type Member = NonNullable<Bundle["products"]>[number];
export function BundleEditor({ creating }: { creating: boolean }) {
  const { id } = useParams(),
    navigate = useNavigate(),
    cache = useQueryClient(),
    toast = useToast();
  const [videos, setVideos] = useState<string[]>([]);
  const [images, setImages] = useState<string[]>([]),
    [members, setMembers] = useState<Member[]>([]),
    [active, setActive] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false);
  const {
    register,
    watch,
    reset,
    setValue,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<Draft>({ defaultValues: newDraft() });
  const query = useQuery({
    queryKey: ["bundle", id],
    queryFn: ({ signal }) =>
      api<Bundle>("/bundles/" + id, "GET", undefined, signal),
    enabled: !creating && /^[a-f0-9]{24}$/i.test(id || ""),
  });
  const loaded = useRef<string | undefined>(undefined);
  useEffect(() => {
    const b = query.data?.data;
    if (b && loaded.current !== b._id) {
      loaded.current = b._id;
      reset({
        ...newDraft(),
        name: b.name,
        subtitle: b.subtitle,
        slug: b.slug,
        description: b.description,
        price: b.price,
        discountEnabled: b.discountEnabled,
        discountPercentage: b.discountPercentage,
      });
      setImages(b.images);
      setVideos(b.videos || []);
      setMembers(b.products || []);
      setActive(b.isActive);
      setDirty(false);
    }
  }, [query.data, reset]);
  useEffect(() => {
    if (!dirty && !isDirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, isDirty]);
  const price = watch("price"),
    enabled = watch("discountEnabled"),
    percentage = watch("discountPercentage"),
    preview = previewPricing(price, enabled, percentage);
  const originalCents = members.reduce(
      (sum, m) => sum + Math.round((m.product?.price || 0) * 100) * m.quantity,
      0,
    ),
    currentCents = members.reduce(
      (sum, m) =>
        sum +
        Math.round((m.product?.finalPrice ?? m.product?.price ?? 0) * 100) *
          m.quantity,
      0,
    ),
    savings = preview
      ? (currentCents - Math.round(preview.finalPrice * 100)) / 100
      : null;
  const updateMembers = (next: Member[]) => {
    setMembers(next);
    setDirty(true);
  };
  async function save(d: Draft) {
    const data = {
      name: d.name,
      subtitle: d.subtitle || "",
      slug: d.slug,
      description: d.description,
      price: d.price,
      currency: "USD",
      discountEnabled: d.discountEnabled,
      discountPercentage: d.discountPercentage,
      images,
      videos,
      isActive: active,
      products: members.map(({ productId, quantity }) => ({
        productId,
        quantity,
      })),
    };
    const parsed = bundleFormSchema.safeParse(data);
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api<Bundle>(
        creating ? "/bundles" : "/bundles/" + id,
        creating ? "POST" : "PATCH",
        parsed.data,
      );
      await cache.invalidateQueries();
      setDirty(false);
      reset(d);
      toast("Bundle saved");
      navigate("/bundles");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!creating && !/^[a-f0-9]{24}$/i.test(id || ""))
    return <ErrorState text="Invalid bundle ID" />;
  if (query.isLoading) return <Loading />;
  if (query.isError)
    return (
      <ErrorState
        text={message(query.error)}
        retry={() => void query.refetch()}
      />
    );
  return (
    <form onSubmit={handleSubmit(save)}>
      <div className="page-heading">
        <div>
          <Link className="text-link" to="/bundles">
            Back to bundles
          </Link>
          <h1>{creating ? "Create bundle" : "Edit bundle"}</h1>
          <p>Combine existing products at a price you choose.</p>
        </div>
        <div className="flex">
          <Link className="btn secondary" to="/bundles">
            Cancel
          </Link>
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save bundle"}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <div className="editor-layout">
        <div className="editor-main">
          <section className="panel form-section">
            <h2>General Information</h2>
            <Field label="Bundle name">
              <input
                {...register("name")}
                onChange={(e) => {
                  void register("name").onChange(e);
                  if (creating) setValue("slug", slugify(e.target.value));
                }}
              />
            </Field>
            <Field label="Bundle subtitle">
              <input {...register("subtitle")} />
            </Field>
            <Field label="Bundle slug">
              <input {...register("slug")} />
            </Field>
            <Field label="Bundle description">
              <textarea {...register("description")} rows={4} />
            </Field>
            <label className="toggle">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => {
                  setActive(e.target.checked);
                  setDirty(true);
                }}
              />
              Published / active
            </label>
          </section>
          <section className="panel form-section">
            <h2>Bundle Images</h2>
            <ImageEditor
              multiple
              hint={watch("name") || "bundle"}
              value={images}
              onChange={(v) => {
                setImages(v);
                setDirty(true);
              }}
            />
          </section>
          <section className="panel form-section">
            <h2>Bundle Videos</h2>
            <VideoEditor
              value={videos}
              onChange={(v) => {
                setVideos(v);
                setDirty(true);
              }}
              hint={watch("name") || "bundle"}
            />
          </section>
          <section className="panel form-section">
            <h2>Bundle Products</h2>
            <p>
              Choose individual color products. Related colors are never added
              automatically.
            </p>
            {members.map((m, index) => (
              <div className="bundle-selection-row" key={m.productId}>
                {m.product?.images[0] && (
                  <img src={m.product.images[0]} alt="" />
                )}
                <div className="bundle-selection-info">
                  <Link to={"/products/" + m.productId}>
                    {m.product?.name || "Unavailable product"}
                  </Link>
                  {m.product && (
                    <>
                      <ProductPrice product={m.product} />
                      <small>
                        {m.product.colors[0]} · Stock: {m.product.stockQuantity}
                      </small>
                    </>
                  )}
                </div>
                <label>
                  Quantity
                  <input
                    type="number"
                    min={1}
                    max={100}
                    aria-label={`Quantity for ${m.product?.name || m.productId}`}
                    value={Number.isNaN(m.quantity) ? "" : m.quantity}
                    onChange={(e) =>
                      updateMembers(
                        members.map((p, i) =>
                          i === index
                            ? { ...p, quantity: e.target.valueAsNumber }
                            : p,
                        ),
                      )
                    }
                  />
                </label>
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={`Move ${m.product?.name} up`}
                  onClick={() => {
                    const next = [...members];
                    [next[index - 1], next[index]] = [
                      next[index],
                      next[index - 1],
                    ];
                    updateMembers(next);
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index === members.length - 1}
                  aria-label={`Move ${m.product?.name} down`}
                  onClick={() => {
                    const next = [...members];
                    [next[index + 1], next[index]] = [
                      next[index],
                      next[index + 1],
                    ];
                    updateMembers(next);
                  }}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  aria-label={`Remove ${m.product?.name}`}
                  onClick={() =>
                    updateMembers(
                      members.filter((p) => p.productId !== m.productId),
                    )
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <CatalogPicker
              kind="products"
              selected={members.map((m) => m.productId)}
              onAdd={(p) =>
                updateMembers([
                  ...members,
                  { productId: p._id, quantity: 1, product: p },
                ])
              }
            />
          </section>
        </div>
        <aside className="editor-side">
          <section className="panel form-section">
            <h2>Pricing &amp; Discount</h2>
            <p>
              Combined original prices:{" "}
              <strong>${(originalCents / 100).toFixed(2)}</strong>
            </p>
            <p>
              Combined current prices:{" "}
              <strong>${(currentCents / 100).toFixed(2)}</strong>
            </p>
            <ProductPricingFields
              register={register}
              errors={errors}
              setValue={setValue}
              price={price}
              enabled={enabled}
              percentage={percentage}
            />
            <p>
              Final selling price:{" "}
              <strong>
                {preview ? "$" + preview.finalPrice.toFixed(2) : "—"}
              </strong>
            </p>
            <p>
              Total savings versus separate purchases:{" "}
              <strong>
                {savings === null ? "—" : "$" + savings.toFixed(2)}
              </strong>
            </p>
            {savings !== null && savings < 0 && (
              <p className="error-banner" role="alert">
                Purchasing the products individually is cheaper than this
                bundle.
              </p>
            )}
            <p>
              The bundle price is manually configured. Product selection and
              individual discounts do not change it.
            </p>
          </section>
        </aside>
      </div>
    </form>
  );
}
