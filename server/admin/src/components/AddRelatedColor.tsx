import { useState } from "react";
import { api, message } from "../services/api";
import { editorSchema, slugify } from "../utils/catalog";
import type { Product } from "../types";
import { Modal, Field } from "./UI";
import { ImageEditor } from "./ImageEditor";
export function AddRelatedColor({
  source,
  onClose,
  onCreated,
}: {
  source: Product;
  onClose: () => void;
  onCreated: (p: Product) => void;
}) {
  const [color, setColor] = useState({
    name: "",
    slug: "",
    hex: "#808080",
    images: [] as string[],
    productSlug: "",
  });
  const [creationKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save() {
    const parsed = editorSchema.shape.colorVariants.element.safeParse(color);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Check the color fields");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { productSlug, ...variant } = parsed.data;
      const result = await api<Product>(
        "/products/" + source._id + "/colors",
        "POST",
        { ...variant, ...(productSlug ? { productSlug } : {}), creationKey },
      );
      onCreated(result.data);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Add related color" onClose={onClose}>
      <p className="hint">
        Creates one independent product using this product's information.
        Existing products remain unchanged. New stock starts at zero.
      </p>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      <Field label="New color name">
        <input
          value={color.name}
          onChange={(e) =>
            setColor({
              ...color,
              name: e.target.value,
              slug:
                !color.slug || color.slug === slugify(color.name)
                  ? slugify(e.target.value)
                  : color.slug,
            })
          }
        />
      </Field>
      <Field label="New color slug">
        <input
          value={color.slug}
          onChange={(e) => setColor({ ...color, slug: e.target.value })}
        />
      </Field>
      <Field label="New color HEX">
        <input
          value={color.hex}
          onChange={(e) => setColor({ ...color, hex: e.target.value })}
        />
      </Field>
      <Field label="New product slug">
        <input
          placeholder="Generated automatically"
          value={color.productSlug}
          onChange={(e) => setColor({ ...color, productSlug: e.target.value })}
        />
      </Field>
      <ImageEditor
        multiple
        value={color.images}
        onChange={(images) => setColor({ ...color, images })}
        hint={source.groupSlug || source.slug}
      />
      <div className="form-actions">
        <button
          type="button"
          className="btn secondary"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void save()}
        >
          {busy ? "Creating…" : "Create color product"}
        </button>
      </div>
    </Modal>
  );
}
