import { VideoEditor } from "../components/VideoEditor";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm, useFieldArray } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  ArrowUpRight,
} from "lucide-react";
import { api, message } from "../services/api";
import { slugify } from "../utils/catalog";
import type { Taxonomy } from "../types";
import {
  Modal,
  Field,
  SearchInput,
  Pager,
  Loading,
  ErrorState,
  Empty,
  Confirm,
  useToast,
} from "../components/UI";
import { ImageEditor } from "../components/ImageEditor";
const schema = z.object({
  videos: z.array(z.string()).max(20),
  name: z.string().trim().min(1, "Enter a name").max(120),
  slug: z
    .string()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers and hyphens",
    ),
  description: z.string().trim().min(1, "Enter a description"),
  image: z.string(),
  headerImage: z.string(),
  items: z
    .array(
      z.object({
        videos: z.array(z.string()).max(20),
        name: z.string().trim().min(1, "Enter a day name"),
        slug: z
          .string()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a valid slug"),
        image: z.string(),
        headerImage: z.string(),
      }),
    )
    .max(31),
});
type Values = z.infer<typeof schema>;
export function Taxonomies({ kind }: { kind: "categories" | "collections" }) {
  const collection = kind === "collections",
    singular = collection ? "collection" : "category",
    title = collection ? "Collections" : "Categories";
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [editing, setEditing] = useState<Taxonomy | "new" | null>(null),
    [deleting, setDeleting] = useState<Taxonomy | null>(null);
  const toast = useToast(),
    cache = useQueryClient();
  const rows = useQuery({
    queryKey: [kind, search, page],
    queryFn: ({ signal }) =>
      api<Taxonomy[]>(
        "/" +
          kind +
          "?" +
          new URLSearchParams({
            search,
            page: String(page),
            limit: localStorage.getItem("modimal-page-size") || "20",
          }),
        "GET",
        undefined,
        signal,
      ),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api("/" + kind + "/" + id, "DELETE"),
    onSuccess: () => {
      setDeleting(null);
      void cache.invalidateQueries();
      toast("Record deleted");
    },
    onError: (e) => toast(message(e), true),
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CATALOG ORGANIZATION</span>
          <h1>{title}</h1>
          <p>
            {collection
              ? "Curate stories, seasonal edits and your Modiweek."
              : "Give every product a place to belong."}
          </p>
        </div>
        <button className="btn" onClick={() => setEditing("new")}>
          <Plus size={17} />
          Add {singular}
        </button>
      </div>
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={"Search " + kind + "…"}
          />
          <span className="muted">
            {rows.data?.pagination?.total ?? "—"} {kind}
          </span>
        </div>
        {rows.isLoading ? (
          <Loading />
        ) : rows.isError ? (
          <ErrorState
            text={message(rows.error)}
            retry={() => void rows.refetch()}
          />
        ) : !rows.data?.data.length ? (
          <Empty title={"No " + kind + " found"} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{collection ? "Collection" : "Category"}</th>
                  <th>Description</th>
                  <th>Products</th>
                  {collection && <th>Day items</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.data.data.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <div className="product-cell">
                        {c.image ? (
                          <img src={c.image} alt="" />
                        ) : (
                          <div className="image-blank">
                            <ImageIcon size={20} />
                          </div>
                        )}
                        <div>
                          <strong>{c.name}</strong>
                          <small>{c.slug}</small>
                        </div>
                      </div>
                    </td>
                    <td className="description-cell">{c.description}</td>
                    <td>
                      <Link
                        className="text-link"
                        to={
                          "/products?" +
                          (collection ? "collection" : "category") +
                          "=" +
                          c.slug
                        }
                      >
                        {c.productsCount || 0} products
                        <ArrowUpRight size={13} />
                      </Link>
                    </td>
                    {collection && <td>{c.items?.length || 0}</td>}
                    <td>
                      <div className="row-actions">
                        <button
                          aria-label={"Edit " + c.name}
                          onClick={() => setEditing(c)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          aria-label={"Delete " + c.name}
                          onClick={() => setDeleting(c)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pagination={rows.data?.pagination} onChange={setPage} />
      </section>
      {editing && (
        <TaxonomyForm
          key={typeof editing === "string" ? "new" : editing._id}
          kind={kind}
          value={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Confirm
          title={"Delete " + singular + "?"}
          text={
            "Remove “" +
            deleting.name +
            "”? Assigned records must be reassigned first. Images remain in your media library."
          }
          busy={remove.isPending}
          onClose={() => setDeleting(null)}
          onConfirm={() => remove.mutate(deleting._id)}
        />
      )}
    </>
  );
}
function TaxonomyForm({
  kind,
  value,
  onClose,
}: {
  kind: "categories" | "collections";
  value: Taxonomy | "new";
  onClose: () => void;
}) {
  const collection = kind === "collections",
    creating = value === "new",
    old = creating ? null : value,
    toast = useToast(),
    cache = useQueryClient(),
    [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      videos: old?.videos || [],
      name: old?.name || "",
      slug: old?.slug || "",
      description: old?.description || "",
      image: old?.image || "",
      headerImage: old?.headerImage || "",
      items: (old?.items || []).map((item) => ({
        ...item,
        videos: item.videos || [],
      })),
    },
  });
  const items = useFieldArray({ control, name: "items" });
  const values = watch();
  return (
    <Modal
      title={
        (creating ? "Add " : "Edit ") + (collection ? "collection" : "category")
      }
      onClose={onClose}
    >
      <form
        onSubmit={handleSubmit(async (data) => {
          setError("");
          const payload = collection
            ? data
            : {
                videos: data.videos,
                name: data.name,
                slug: data.slug,
                description: data.description,
                image: data.image,
              };
          try {
            await api(
              "/" + kind + (old ? "/" + old._id : ""),
              creating ? "POST" : "PATCH",
              payload,
            );
            await cache.invalidateQueries();
            toast("Saved successfully");
            onClose();
          } catch (e) {
            setError(message(e));
          }
        })}
      >
        <div className="form-grid">
          <Field label="Name" error={errors.name?.message}>
            <input
              {...register("name")}
              onChange={(e) => {
                void register("name").onChange(e);
                if (creating) setValue("slug", slugify(e.target.value));
              }}
            />
          </Field>
          <Field label="Slug" error={errors.slug?.message}>
            <input {...register("slug")} />
          </Field>
        </div>
        <Field label="Description" error={errors.description?.message}>
          <textarea rows={3} {...register("description")} />
        </Field>
        <div className="field">
          <span>{collection ? "Collection image" : "Category image"}</span>
          <ImageEditor
            value={values.image ? [values.image] : []}
            onChange={(v) => setValue("image", v[0] || "")}
            hint={values.slug}
          />
        </div>
        {collection && (
          <>
            <div className="field">
              <span>Header image</span>
              <ImageEditor
                value={values.headerImage ? [values.headerImage] : []}
                onChange={(v) => setValue("headerImage", v[0] || "")}
                hint={"header-" + values.slug}
              />
            </div>
            <div className="section-title">
              <div>
                <h3>Nested day items</h3>
                <p>
                  Use the parent slug “modiweek” to assign these days to
                  products.
                </p>
              </div>
            </div>
            {items.fields.map((item, i) => (
              <div className="day-editor" key={item.id}>
                <div className="day-heading">
                  <strong>Day {i + 1}</strong>
                  <div className="row-actions">
                    <button
                      type="button"
                      aria-label="Move day up"
                      disabled={i === 0}
                      onClick={() => items.move(i, i - 1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Move day down"
                      disabled={i === items.fields.length - 1}
                      onClick={() => items.move(i, i + 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label="Remove day"
                      onClick={() => items.remove(i)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="form-grid">
                  <Field
                    label="Day name"
                    error={errors.items?.[i]?.name?.message}
                  >
                    <input
                      {...register(`items.${i}.name`)}
                      onChange={(e) => {
                        void register(`items.${i}.name`).onChange(e);
                        if (
                          !old?.items?.some(
                            (d) => d.slug === values.items[i].slug,
                          )
                        )
                          setValue(`items.${i}.slug`, slugify(e.target.value));
                      }}
                    />
                  </Field>
                  <Field
                    label="Day slug"
                    error={errors.items?.[i]?.slug?.message}
                  >
                    <input {...register(`items.${i}.slug`)} />
                  </Field>
                </div>
                <VideoEditor
                  value={values.items[i]?.videos || []}
                  onChange={(v) =>
                    setValue(`items.${i}.videos`, v, { shouldDirty: true })
                  }
                  hint={values.items[i]?.slug || "day"}
                />
                <div className="form-grid">
                  <div className="field">
                    <span>Day image</span>
                    <ImageEditor
                      value={
                        values.items[i]?.image ? [values.items[i].image] : []
                      }
                      onChange={(v) => setValue(`items.${i}.image`, v[0] || "")}
                      hint={values.items[i]?.slug}
                    />
                  </div>
                  <div className="field">
                    <span>Day header image</span>
                    <ImageEditor
                      value={
                        values.items[i]?.headerImage
                          ? [values.items[i].headerImage]
                          : []
                      }
                      onChange={(v) =>
                        setValue(`items.${i}.headerImage`, v[0] || "")
                      }
                      hint={"header-" + values.items[i]?.slug}
                    />
                  </div>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                items.append({
                  name: "",
                  slug: "",
                  image: "",
                  headerImage: "",
                  videos: [],
                })
              }
            >
              <Plus size={16} />
              Add day item
            </button>
          </>
        )}
        <section className="form-section">
          <h3>Videos</h3>
          <VideoEditor
            value={values.videos}
            onChange={(v) => setValue("videos", v, { shouldDirty: true })}
            hint={values.slug || "taxonomy"}
          />
        </section>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <p className="hint">
          Assigned slugs and day slugs are protected. Reassign products before
          changing or removing them.
        </p>
        <div className="form-actions">
          <button type="button" className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving…"
              : "Save " + (collection ? "collection" : "category")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
