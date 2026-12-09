import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Star, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, client, message } from "../services/api";
import { useToast, Modal, Empty, Loading, ErrorState } from "./UI";
import type { Media } from "../types";
export function ImageEditor({
  value,
  onChange,
  multiple = false,
  hint = "image",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  multiple?: boolean;
  hint?: string;
}) {
  const [progress, setProgress] = useState<number | null>(null),
    [library, setLibrary] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    toast = useToast();
  const [libraryPage, setLibraryPage] = useState(1);
  const images = useQuery({
    queryKey: ["media-picker", libraryPage],
    queryFn: ({ signal }) =>
      api<Media[]>(
        "/uploads?type=image&limit=24&page=" + libraryPage,
        "GET",
        undefined,
        signal,
      ),
    enabled: library,
  });
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    if (list.length > 8) {
      toast("Upload up to 8 images at a time", true);
      return;
    }
    if (
      list.some(
        (f) =>
          !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
          f.size > 5 * 1024 * 1024,
      )
    ) {
      toast("Use PNG, JPEG or WebP images no larger than 5 MB each", true);
      return;
    }
    if (!multiple && list.length > 1) {
      toast("Choose one image for this field", true);
      return;
    }
    const data = new FormData();
    data.append("hint", hint);
    list.forEach((f) => data.append("images", f));
    setProgress(0);
    try {
      const r = await client.post("/uploads", data, {
        onUploadProgress: (e) =>
          setProgress(Math.round((e.loaded / (e.total || e.loaded)) * 100)),
      });
      onChange(
        multiple
          ? [...value, ...r.data.data.map((i: Media) => i.url)]
          : [r.data.data[0].url],
      );
      toast("Images uploaded");
    } catch (e) {
      toast(message(e), true);
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }
  const move = (i: number, to: number) => {
    const next = [...value];
    [next[i], next[to]] = [next[to], next[i]];
    onChange(next);
  };
  return (
    <div className="image-editor">
      <div className="image-grid">
        {value.map((url, i) => (
          <div className="image-tile" key={url + "-" + i}>
            <img src={url} alt={"Selected image " + (i + 1)} />
            {i === 0 && multiple && (
              <span className="image-primary">Primary</span>
            )}
            <div className="image-actions">
              {multiple && (
                <>
                  <button
                    type="button"
                    aria-label="Move image left"
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Move image right"
                    disabled={i === value.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Set primary image"
                    disabled={i === 0}
                    onClick={() =>
                      onChange([url, ...value.filter((_, n) => n !== i)])
                    }
                  >
                    <Star size={14} />
                  </button>
                </>
              )}
              <button
                type="button"
                aria-label="Remove image from record"
                onClick={() => onChange(value.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div
        className="dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (progress === null) void upload(e.dataTransfer.files);
        }}
      >
        <ImagePlus size={26} />
        <strong>Drop images here</strong>
        <span>PNG, JPEG or WebP · 5 MB per file</span>
        <div className="flex">
          <button
            type="button"
            className="btn secondary"
            disabled={progress !== null}
            onClick={() => input.current?.click()}
          >
            Choose files
          </button>
          <button
            type="button"
            className="btn subtle"
            onClick={() => setLibrary(true)}
          >
            Media library
          </button>
        </div>
        <input
          hidden
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={multiple}
          onChange={(e) => void upload(e.target.files)}
        />
        {progress !== null && (
          <>
            <progress max={100} value={progress} />
            <span>
              {progress < 100
                ? progress + "% uploaded"
                : "Validating and saving…"}
            </span>
          </>
        )}
      </div>
      {library && (
        <Modal
          title="Choose from media library"
          onClose={() => setLibrary(false)}
        >
          {images.isLoading ? (
            <Loading />
          ) : images.isError ? (
            <ErrorState
              text={message(images.error)}
              retry={() => void images.refetch()}
            />
          ) : !images.data?.data.length ? (
            <Empty title="No uploaded images yet" />
          ) : (
            <div className="media-picker">
              {images.data.data.map((i) => (
                <button
                  type="button"
                  key={i.id}
                  onClick={() => {
                    onChange(
                      multiple ? [...new Set([...value, i.url])] : [i.url],
                    );
                    setLibrary(false);
                  }}
                >
                  <img src={i.url} alt={i.filename} />
                  <span>{i.filename}</span>
                </button>
              ))}
            </div>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={libraryPage === 1}
              onClick={() => setLibraryPage((p) => p - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn secondary"
              disabled={
                libraryPage >= (images.data?.pagination?.totalPages || 1)
              }
              onClick={() => setLibraryPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
