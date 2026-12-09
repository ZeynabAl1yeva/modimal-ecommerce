import { z } from "zod";
export const videoUrlPattern =
  /^\/videos\/upload-[a-z0-9-]{1,90}-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.mp4$/;
export const videoUrlsSchema = z
  .array(z.string().regex(videoUrlPattern))
  .max(20)
  .refine(
    (values) => new Set(values).size === values.length,
    "Remove duplicate video URLs",
  )
  .default([]);
export const videoArrayField = () => ({
  type: [String],
  default: [],
  validate: {
    validator: (values) =>
      values.length <= 20 &&
      new Set(values).size === values.length &&
      values.every((value) => videoUrlPattern.test(value)),
    message: "Use up to 20 unique managed MP4 URLs",
  },
});
export const withVideoDefaults = (value) => ({
  ...value,
  videos: value.videos || [],
  ...(value.items
    ? {
        items: value.items.map((item) => ({
          ...item,
          videos: item.videos || [],
        })),
      }
    : {}),
});
