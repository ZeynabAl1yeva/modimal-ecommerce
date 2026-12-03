import type {
  FieldErrors,
  UseFormRegister,
  UseFormSetValue,
} from "react-hook-form";
import type { Draft } from "../utils/catalog";
import { previewPricing } from "../utils/pricing";
import { Field } from "./UI";
import { ProductPrice } from "./ProductPrice";
export function ProductPricingFields({
  register,
  errors,
  setValue,
  price,
  enabled,
  percentage,
}: {
  register: UseFormRegister<Draft>;
  errors: FieldErrors<Draft>;
  setValue: UseFormSetValue<Draft>;
  price: number;
  enabled: boolean;
  percentage: number;
}) {
  const preview = previewPricing(price, enabled, percentage);
  return (
    <div className="product-pricing-fields">
      <div className="form-grid">
        <Field label="Original price (USD)" error={errors.price?.message}>
          <input
            type="number"
            min="0"
            step="0.01"
            {...register("price", { valueAsNumber: true })}
          />
        </Field>
        <Field label="Currency">
          <input value="USD" readOnly />
        </Field>
      </div>
      <label className="toggle">
        <input
          type="checkbox"
          {...register("discountEnabled")}
          onChange={(event) => {
            void register("discountEnabled").onChange(event);
            if (!event.target.checked)
              setValue("discountPercentage", 0, {
                shouldDirty: true,
                shouldValidate: true,
              });
          }}
        />
        <span>Enable discount</span>
      </label>
      {enabled && (
        <>
          <Field
            label="Discount percentage (%)"
            error={errors.discountPercentage?.message}
          >
            <input
              type="number"
              min="0"
              max="100"
              step="any"
              {...register("discountPercentage", { valueAsNumber: true })}
            />
          </Field>
          {preview ? (
            <div className="discount-preview" aria-live="polite">
              <Field label="Discounted price (USD)">
                <input value={preview.finalPrice.toFixed(2)} readOnly />
              </Field>
              <p>
                Customer savings:{" "}
                <strong>${preview.discountAmount.toFixed(2)}</strong>
              </p>
              <ProductPrice
                product={{
                  price,
                  discountEnabled: true,
                  discountPercentage: percentage,
                  discountedPrice: preview.finalPrice,
                  finalPrice: preview.finalPrice,
                }}
              />
            </div>
          ) : (
            <p className="field-error" role="alert">
              Enter a valid original price and a discount greater than 0% and at
              most 100%.
            </p>
          )}
        </>
      )}
    </div>
  );
}
