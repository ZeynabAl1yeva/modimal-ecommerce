// Temporary admin preview only. Saved/checkout values always come from the backend.
export function previewPricing(
  price: number,
  enabled: boolean,
  percentage: number,
) {
  if (
    !Number.isFinite(price) ||
    price < 0 ||
    price > 100000 ||
    Math.abs(price * 100 - Math.round(price * 100)) >= 1e-7 ||
    !Number.isFinite(percentage) ||
    percentage < 0 ||
    percentage > 100 ||
    (enabled && percentage <= 0)
  )
    return null;
  const ratio = (value: number): [bigint, bigint] => {
    const [coefficient, exponent = "0"] = String(value)
      .toLowerCase()
      .split("e");
    const [whole, fraction = ""] = coefficient.split(".");
    const scale = fraction.length - Number(exponent),
      n = BigInt(whole + fraction);
    return scale < 0
      ? [n * 10n ** BigInt(-scale), 1n]
      : [n, 10n ** BigInt(scale)];
  };
  const rounded = (n: bigint, d: bigint) => (2n * n + d) / (2n * d);
  const [priceN, priceD] = ratio(price),
    cents = rounded(priceN * 100n, priceD);
  const [n, d] = ratio(percentage);
  const finalCents = enabled
    ? rounded(cents * (100n * d - n), 100n * d)
    : cents;
  return {
    finalPrice: Number(finalCents) / 100,
    discountAmount: Number(cents - finalCents) / 100,
  };
}
