import { VideoEditor } from "../components/VideoEditor";
import { isProductId, productDetailPath } from "../utils/productRoute";
import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient, skipToken } from "@tanstack/react-query";
import { ArrowLeft, Plus, Trash2, Save } from "lucide-react";
import { api, allTaxonomy, message } from "../services/api";
import {
  newDraft,
  toDraft,
  toPayload,
  editorSchema,
  slugify,
} from "../utils/catalog";
import type { Draft } from "../utils/catalog";
import type { Product } from "../types";
import { Field, Loading, ErrorState, useToast } from "../components/UI";
import { ProductPricingFields } from "../components/ProductPricingFields";
import { RelatedProducts } from "../components/RelatedProducts";
import { AddRelatedColor } from "../components/AddRelatedColor";
import { ImageEditor } from "../components/ImageEditor";
import { BundleMembership } from "../components/CatalogPicker";
import type { Bundle } from "../types";
export function ProductEditor({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams(),
    creating = mode === "create",
    navigate = useNavigate(),
    toast = useToast(),
    cache = useQueryClient();
  const [collectionSearch, setCollectionSearch] = useState(""),
    [customSize, setCustomSize] = useState(""),
    [saving, setSaving] = useState(false),
    [serverError, setServerError] = useState("");
  const [creationKey] = useState(() => crypto.randomUUID());
  const [addingColor, setAddingColor] = useState(false);
  const [bundleSelection, setBundleSelection] = useState<Bundle[]>([]),
    [membershipTouched, setMembershipTouched] = useState(false),
    [colorBundles, setColorBundles] = useState<Record<string, Bundle[]>>({});
  const validDetail = !creating && isProductId(id);
  const product = useQuery({
    queryKey: ["product", creating ? "create" : id],
    queryFn: validDetail
      ? ({ signal }) =>
          api<Product>(productDetailPath(id), "GET", undefined, signal)
      : skipToken,
  });
  const cats = useQuery({
      queryKey: ["category-options"],
      queryFn: ({ signal }) => allTaxonomy("categories", signal),
    }),
    cols = useQuery({
      queryKey: ["collection-options"],
      queryFn: ({ signal }) => allTaxonomy("collections", signal),
    });
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<Draft>({
    resolver: zodResolver(editorSchema),
    defaultValues: newDraft(),
  });
  const colors = useFieldArray({ control, name: "colorVariants" }),
    details = useFieldArray({ control, name: "details" });
  const loadedProductId = useRef<string | undefined>(undefined);
  useEffect(() => {
    const next = product.data?.data;
    if (
      next &&
      (loadedProductId.current !== next._id || (!isDirty && !membershipTouched))
    ) {
      loadedProductId.current = next._id;
      reset(toDraft(next));
      setBundleSelection(next.bundles || []);
      setMembershipTouched(false);
    }
  }, [product.data, reset, isDirty, membershipTouched]);
  useEffect(() => {
    if (
      !isDirty &&
      !membershipTouched &&
      !Object.values(colorBundles).some((v) => v.length)
    )
      return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, membershipTouched, colorBundles]);
  const selected = watch("collections"),
    days = watch("modiweekDays"),
    sizes = watch("sizes"),
    variants = watch("colorVariants"),
    defaultColor = watch("defaultColor"),
    quantity = watch("stockQuantity");
  useEffect(() => {
    if (quantity === 0) setValue("inStock", false);
  }, [quantity, setValue]);
  const toggle = (
    key: "collections" | "modiweekDays" | "sizes",
    value: string,
  ) => {
    const a = watch(key);
    const next = a.includes(value)
      ? a.filter((i) => i !== value)
      : [...a, value];
    setValue(key, next, { shouldDirty: true, shouldValidate: true });
    if (key === "collections") {
      if (!next.includes("modiweek")) setValue("modiweekDays", []);
      setValue(
        "isBestSeller",
        next.some((c) => ["best-sellers", "best-seller"].includes(c)),
        { shouldDirty: true },
      );
    }
  };
  const mw = cols.data?.find((c) => c.slug === "modiweek");
  const removeColor = (i: number) => {
    const removed = variants[i];
    const remaining = variants.filter((_, n) => n !== i);
    colors.remove(i);
    if (defaultColor === removed.slug)
      setValue("defaultColor", remaining[0]?.slug || "", {
        shouldDirty: true,
        shouldValidate: true,
      });
  };
  if (!creating && !validDetail)
    return (
      <ErrorState text="Invalid product ID. Open a product from the Products page." />
    );
  if (product.isLoading || cats.isLoading || cols.isLoading) return <Loading />;
  if (product.isError || cats.isError || cols.isError)
    return (
      <ErrorState
        text={message(product.error || cats.error || cols.error)}
        retry={() => {
          if (validDetail) void product.refetch();
          void cats.refetch();
          void cols.refetch();
        }}
      />
    );
  async function save(data: Draft) {
    setSaving(true);
    setServerError("");
    try {
      const result = await api<Product>(
        creating ? "/products" : productDetailPath(id),
        creating ? "POST" : "PATCH",
        {
          ...toPayload(data),
          ...(creating ? { creationKey } : {}),
          ...(creating && Object.values(colorBundles).some((v) => v.length)
            ? {
                colorBundleMemberships: Object.fromEntries(
                  data.colorVariants.map((v, i) => [
                    v.slug,
                    (colorBundles[colors.fields[i]?.id] || []).map(
                      (b) => b._id,
                    ),
                  ]),
                ),
              }
            : {}),
          ...(!creating && membershipTouched
            ? { bundleIds: bundleSelection.map((b) => b._id) }
            : {}),
        },
      );
      await cache.invalidateQueries();
      reset(data);
      toast(
        creating
          ? `Product successfully created with ${result.data.colorCount || data.colorVariants.length} color variations.`
          : "Product saved",
      );
      navigate("/products");
    } catch (e) {
      setServerError(message(e));
      toast(message(e), true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      onSubmit={handleSubmit(save, () =>
        toast("Check the highlighted fields before saving", true),
      )}
    >
      <div className="page-heading">
        <div>
          <Link className="text-link back-link" to="/products">
            <ArrowLeft size={15} />
            Products
          </Link>
          <h1>{creating ? "Add a product" : "Edit product"}</h1>
          <p>A considered piece starts with the details.</p>
        </div>
        <div className="flex">
          <Link className="btn secondary" to="/products">
            Cancel
          </Link>
          <button className="btn" disabled={saving}>
            <Save size={17} />
            {saving ? "Saving…" : "Save product"}
          </button>
        </div>
      </div>
      {serverError && (
        <p className="error-banner" role="alert">
          {serverError}
        </p>
      )}
      {addingColor && product.data && (
        <AddRelatedColor
          source={product.data.data}
          onClose={() => setAddingColor(false)}
          onCreated={(p) => {
            setAddingColor(false);
            void cache.invalidateQueries();
            navigate(productDetailPath(p._id));
          }}
        />
      )}
      {!creating && product.data && (
        <RelatedProducts
          product={product.data.data}
          isDirty={isDirty || membershipTouched}
          onAdd={() => {
            reset(toDraft(product.data!.data));
            setAddingColor(true);
          }}
          onNavigate={(nextId) => navigate(productDetailPath(nextId))}
        />
      )}
      {(!cats.data?.length || !cols.data?.length) && (
        <div className="error-banner">
          Create at least one <Link to="/categories">category</Link> and{" "}
          <Link to="/collections">collection</Link> before adding a product.
        </div>
      )}
      <div className="editor-layout">
        <div className="editor-main">
          <section className="panel form-section">
            <h2>Product Videos</h2>
            <p>
              These videos belong to this product. Initial color creation copies
              them once; later edits remain independent.
            </p>
            <VideoEditor
              value={watch("videos")}
              onChange={(v) =>
                setValue("videos", v, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              hint={watch("name") || "product"}
            />
          </section>
          <section className="panel form-section">
            <h2>Bundle Membership</h2>
            <p>
              Manage existing bundles for each individual color. Removing a
              product from a two-product active bundle requires deactivating or
              updating that bundle first.
            </p>
            {creating ? (
              colors.fields.map((field, i) => (
                <div key={field.id}>
                  <h3>{variants[i]?.name || `Color ${i + 1}`}</h3>
                  <BundleMembership
                    value={colorBundles[field.id] || []}
                    onChange={(value) => {
                      setColorBundles((current) => ({
                        ...current,
                        [field.id]: value,
                      }));
                      setValue("name", watch("name"), { shouldDirty: true });
                    }}
                  />
                </div>
              ))
            ) : (
              <BundleMembership
                value={bundleSelection}
                onChange={(value) => {
                  setBundleSelection(value);
                  setMembershipTouched(true);
                }}
              />
            )}
          </section>
          <section className="panel form-section">
            <div className="section-title">
              <span>01</span>
              <div>
                <h2>Basic information</h2>
                <p>The essentials customers will see.</p>
              </div>
            </div>
            <Field label="Product name" error={errors.name?.message}>
              <input
                {...register("name")}
                onChange={(e) => {
                  void register("name").onChange(e);
                  if (creating)
                    setValue("slug", slugify(e.target.value), {
                      shouldDirty: true,
                    });
                }}
                placeholder="e.g. Linen wrap top"
              />
            </Field>
            <Field label="Product Subtitle" error={errors.subtitle?.message}>
              <input
                type="text"
                maxLength={200}
                placeholder="e.g. Versatile Wrap Blouse"
                {...register("subtitle")}
              />
            </Field>
            <div className="form-grid">
              {!creating && (
                <Field label="MongoDB ID">
                  <input value={product.data?.data._id || ""} readOnly />
                </Field>
              )}
              {creating && (
                <p className="hint">
                  MongoDB assigns the product ID automatically when you save.
                </p>
              )}
              <Field label="Slug" error={errors.slug?.message}>
                <input {...register("slug")} />
              </Field>
            </div>
            <Field label="Description" error={errors.description?.message}>
              <textarea rows={4} {...register("description")} />
            </Field>
            <ProductPricingFields
              register={register}
              errors={errors}
              setValue={setValue}
              price={watch("price")}
              enabled={watch("discountEnabled")}
              percentage={watch("discountPercentage")}
            />
          </section>
          <section className="panel form-section">
            <div className="section-title">
              <span>02</span>
              <div>
                <h2>
                  {creating ? "Color Variants & Images" : "Color & Images"}
                </h2>
                <p>
                  Each color has its own gallery. The default color’s first
                  image appears on product cards.
                </p>
              </div>
            </div>
            <p className="hint">
              {creating
                ? "Each color creates an independent product. Up to 50 colors and 20 images per color."
                : "Only this product's color and gallery are edited here. Related products keep their own galleries."}
            </p>
            {colors.fields.map((field, i) => (
              <div className="day-editor" key={field.id}>
                <div className="day-heading">
                  <strong>Color {i + 1}</strong>
                  <div className="flex">
                    <label className="flex">
                      <input
                        type="radio"
                        name="default-color"
                        aria-label={"Use color " + (i + 1) + " as default"}
                        disabled={!variants[i]?.slug}
                        checked={
                          Boolean(variants[i]?.slug) &&
                          defaultColor === variants[i]?.slug
                        }
                        onChange={() =>
                          setValue("defaultColor", variants[i].slug, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                      />
                      Default color
                    </label>
                    {creating && (
                      <button
                        type="button"
                        aria-label="Remove color"
                        onClick={() => removeColor(i)}
                      >
                        <Trash2 size={17} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="form-grid">
                  <Field
                    label={"Color " + (i + 1) + " name"}
                    error={errors.colorVariants?.[i]?.name?.message}
                  >
                    <input
                      placeholder="Color name"
                      {...register(`colorVariants.${i}.name`)}
                      onChange={(e) => {
                        const previous = { ...variants[i] };
                        void register(`colorVariants.${i}.name`).onChange(e);
                        if (
                          !previous.slug ||
                          previous.slug === slugify(previous.name)
                        ) {
                          const slug = slugify(e.target.value);
                          setValue(`colorVariants.${i}.slug`, slug, {
                            shouldDirty: true,
                          });
                          if (defaultColor === previous.slug || !defaultColor)
                            setValue("defaultColor", slug, {
                              shouldDirty: true,
                            });
                        }
                      }}
                    />
                  </Field>
                  <Field
                    label={"Color " + (i + 1) + " slug"}
                    error={errors.colorVariants?.[i]?.slug?.message}
                  >
                    <input
                      {...register(`colorVariants.${i}.slug`)}
                      onChange={(e) => {
                        const previous = variants[i].slug;
                        void register(`colorVariants.${i}.slug`).onChange(e);
                        if (defaultColor === previous)
                          setValue("defaultColor", e.target.value, {
                            shouldDirty: true,
                          });
                      }}
                    />
                  </Field>
                </div>
                <div className="color-row">
                  {creating && (
                    <Field
                      label={"Color " + (i + 1) + " product slug"}
                      error={errors.colorVariants?.[i]?.productSlug?.message}
                    >
                      <input
                        placeholder="Generated automatically"
                        {...register(`colorVariants.${i}.productSlug`)}
                      />
                    </Field>
                  )}
                  <input
                    type="color"
                    aria-label={"Color " + (i + 1) + " picker"}
                    {...register(`colorVariants.${i}.hex`)}
                  />
                  <input
                    aria-label={"Color " + (i + 1) + " hex"}
                    {...register(`colorVariants.${i}.hex`)}
                  />
                  {errors.colorVariants?.[i]?.hex && (
                    <small className="field-error">
                      {errors.colorVariants[i]?.hex?.message}
                    </small>
                  )}
                </div>
                <div className="field">
                  <span>{variants[i]?.name || "Color " + (i + 1)} gallery</span>
                  <ImageEditor
                    multiple
                    value={variants[i]?.images || []}
                    onChange={(gallery) =>
                      setValue(`colorVariants.${i}.images`, gallery, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    hint={
                      (watch("slug") || "product") +
                      "-" +
                      (variants[i]?.slug || "color")
                    }
                  />
                  {errors.colorVariants?.[i]?.images && (
                    <small className="field-error">
                      {errors.colorVariants[i]?.images?.message}
                    </small>
                  )}
                </div>
              </div>
            ))}
            {creating && (
              <button
                type="button"
                className="btn secondary"
                disabled={colors.fields.length >= 50}
                onClick={() =>
                  colors.append({
                    name: "",
                    slug: "",
                    hex: "#8A9A80",
                    images: [],
                  })
                }
              >
                <Plus size={15} />
                Add color
              </button>
            )}
            {(errors.colorVariants?.message ||
              errors.colorVariants?.root?.message) && (
              <small className="field-error">
                {errors.colorVariants.message ||
                  errors.colorVariants.root?.message}
              </small>
            )}
            {errors.defaultColor && (
              <small className="field-error">
                {errors.defaultColor.message}
              </small>
            )}
          </section>
          <section className="panel form-section">
            <div className="section-title">
              <span>03</span>
              <div>
                <h2>Sizes</h2>
                <p>
                  Stock belongs to this product and is shared across its sizes.
                </p>
              </div>
            </div>
            <div className="field">
              <span>Sizes</span>
              <div className="chips">
                {[
                  ...new Set([
                    "XXS",
                    "XS",
                    "S",
                    "M",
                    "L",
                    "XL",
                    "XXL",
                    "3XL",
                    ...sizes,
                  ]),
                ].map((size) => (
                  <button
                    type="button"
                    aria-pressed={sizes.includes(size)}
                    key={size}
                    className={sizes.includes(size) ? "selected" : ""}
                    onClick={() => toggle("sizes", size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <div className="flex">
                <input
                  aria-label="Custom size"
                  value={customSize}
                  onChange={(e) => setCustomSize(e.target.value)}
                  placeholder="Custom size"
                  maxLength={30}
                />
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    if (customSize.trim()) {
                      setValue(
                        "sizes",
                        [...new Set([...sizes, customSize.trim()])],
                        { shouldDirty: true, shouldValidate: true },
                      );
                      setCustomSize("");
                    }
                  }}
                >
                  Add size
                </button>
              </div>
              {errors.sizes && (
                <small className="field-error">{errors.sizes.message}</small>
              )}
            </div>
          </section>
          <section className="panel form-section">
            <div className="section-title">
              <span>04</span>
              <div>
                <h2>Product details</h2>
                <p>Help customers understand and care for each piece.</p>
              </div>
            </div>
            {(
              ["careInstructions", "fitting", "shippingAndReturns"] as const
            ).map((key, i) => (
              <Field
                key={key}
                label={
                  ["Care instructions", "Fitting", "Shipping & returns"][i]
                }
                error={errors[key]?.message}
              >
                <textarea rows={2} {...register(key)} />
              </Field>
            ))}
            <Field
              label="Product Details"
              error={errors.productDetailsDescription?.message}
            >
              <textarea
                rows={5}
                maxLength={5000}
                placeholder="Optional product-specific information for the Product Detail accordion"
                {...register("productDetailsDescription")}
              />
            </Field>
            <div className="field">
              <span>Detail entries</span>
              {details.fields.map((f, i) => (
                <div className="detail-row" key={f.id}>
                  <div>
                    <input
                      aria-label={"Product detail " + (i + 1)}
                      {...register(`details.${i}.value` as const)}
                      placeholder="e.g. Relaxed silhouette"
                    />
                    {errors.details?.[i]?.value && (
                      <small className="field-error">
                        {errors.details[i]?.value?.message}
                      </small>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Remove product detail"
                    onClick={() => details.remove(i)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="text-link"
                onClick={() => details.append({ value: "" })}
              >
                <Plus size={15} />
                Add detail
              </button>
              {errors.details?.message && (
                <small className="field-error">{errors.details.message}</small>
              )}
            </div>
          </section>
        </div>
        <aside className="editor-aside">
          <section className="panel form-section">
            <h2>Organization</h2>
            <Field label="Category" error={errors.category?.message}>
              <select {...register("category")}>
                <option value="">Select a category</option>
                {cats.data?.map((c) => (
                  <option key={c._id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="field">
              <span>Collections</span>
              <input
                aria-label="Search available collections"
                value={collectionSearch}
                onChange={(e) => setCollectionSearch(e.target.value)}
                placeholder="Find a collection…"
              />
              <div className="check-list">
                {cols.data
                  ?.filter((c) =>
                    c.name
                      .toLowerCase()
                      .includes(collectionSearch.toLowerCase()),
                  )
                  .map((c) => (
                    <label key={c._id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(c.slug)}
                        onChange={() => toggle("collections", c.slug)}
                      />
                      {c.name}
                    </label>
                  ))}
              </div>
              {errors.collections && (
                <small className="field-error">
                  {errors.collections.message}
                </small>
              )}
            </div>
            {selected.includes("modiweek") && (
              <div className="field">
                <span>Modiweek days</span>
                {mw?.items?.length ? (
                  <div className="check-list">
                    {mw.items.map((d) => (
                      <label key={d.slug}>
                        <input
                          type="checkbox"
                          checked={days.includes(d.slug)}
                          onChange={() => toggle("modiweekDays", d.slug)}
                        />
                        {d.name}
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="muted">
                    Add day items to the Modiweek collection first.
                  </p>
                )}
              </div>
            )}
          </section>
          <section className="panel form-section">
            <h2>Inventory</h2>
            <p className="hint">
              {creating
                ? "Starting stock is assigned only to the selected default color. Other colors start at zero."
                : "Stock belongs to the color opened for editing. New colors start at zero; open each color from the product list to allocate its stock."}
            </p>
            <Field label="Stock quantity" error={errors.stockQuantity?.message}>
              <input
                type="number"
                min="0"
                step="1"
                {...register("stockQuantity", { valueAsNumber: true })}
              />
            </Field>
            <label className="toggle">
              <input
                type="checkbox"
                {...register("inStock")}
                disabled={quantity === 0}
              />
              <span>Available for checkout</span>
            </label>
            <p className="hint">
              Zero quantity automatically marks this product out of stock.
            </p>
          </section>
          <section className="panel form-section">
            <h2>Merchandising</h2>
            <label className="toggle">
              <input type="checkbox" {...register("isNew")} />
              <span>New arrival</span>
            </label>
            <label className="toggle">
              <input type="checkbox" {...register("isBestSeller")} />
              <span>Best seller</span>
            </label>
            <p className="hint">
              The Best seller toggle adds or removes membership in the
              best-sellers collection on save.
            </p>
          </section>
          <p className="hint">
            Your changes become visible through the public API as soon as you
            save.
          </p>
        </aside>
      </div>
      <div className="editor-save">
        <span>
          {isDirty ||
          membershipTouched ||
          Object.values(colorBundles).some((v) => v.length)
            ? "You have unsaved changes"
            : "All fields are up to date"}
        </span>
        <button className="btn" disabled={saving}>
          {saving ? "Saving…" : "Save product"}
        </button>
      </div>
    </form>
  );
}
