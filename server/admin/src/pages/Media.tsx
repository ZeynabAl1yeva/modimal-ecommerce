import { VideoEditor } from "../components/VideoEditor";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2, ExternalLink } from "lucide-react";
import { api, message } from "../services/api";
import type { Media as MediaType } from "../types";
import {
  Loading,
  ErrorState,
  Empty,
  SearchInput,
  Pager,
  Confirm,
  useToast,
  Modal,
} from "../components/UI";
import { ImageEditor } from "../components/ImageEditor";
export function Media() {
  const [type, setType] = useState("all"),
    [preview, setPreview] = useState<MediaType | null>(null);
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [deleting, setDeleting] = useState<MediaType | null>(null);
  const toast = useToast(),
    cache = useQueryClient();
  const rows = useQuery({
    queryKey: ["media", search, page, type],
    queryFn: ({ signal }) =>
      api<MediaType[]>(
        "/uploads?" +
          new URLSearchParams({
            search,
            page: String(page),
            limit: "24",
            type,
          }),
        "GET",
        undefined,
        signal,
      ),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api("/uploads/" + id, "DELETE"),
    onSuccess: () => {
      setDeleting(null);
      void cache.invalidateQueries();
      toast("Media deleted");
    },
    onError: (e) => toast(message(e), true),
  });
  async function publish(item: MediaType) {
    try {
      await api("/uploads/" + item.id, "PATCH", {
        isPublished: !item.isPublished,
      });
      await cache.invalidateQueries();
      toast(item.isPublished ? "Video unpublished" : "Video published");
    } catch (error) {
      toast(message(error), true);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSETS</span>
          <h1>Media library</h1>
          <p>
            Images and MP4 videos for your storefront. Referenced files are
            protected.
          </p>
        </div>
      </div>
      <section className="panel form-section">
        <ImageEditor
          multiple
          value={[]}
          onChange={() => {
            void cache.invalidateQueries({ queryKey: ["media"] });
            void cache.invalidateQueries({ queryKey: ["media-picker"] });
          }}
          hint="library"
        />
      </section>
      <section className="panel form-section">
        <h2>Upload videos</h2>
        <VideoEditor
          standalone
          value={[]}
          onChange={() => {
            void cache.invalidateQueries({ queryKey: ["media"] });
          }}
          hint="library"
        />
      </section>
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search uploaded filenames…"
          />
          <select
            aria-label="Media type"
            value={type}
            onChange={(event) => {
              setType(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Media</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
          </select>
          <span className="muted">
            {rows.data?.pagination?.total ?? "—"} uploaded files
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
          <Empty title="No uploads yet">
            Upload images or MP4 videos above, or add them while editing your
            catalog.
          </Empty>
        ) : (
          <div className="media-grid">
            {rows.data.data.map((i) => (
              <article className="media-card" key={i.id}>
                {i.mediaType === "video" ? (
                  <video
                    src={i.isPublished ? i.url : i.previewUrl}
                    preload="metadata"
                    playsInline
                    aria-label={i.originalFilename || i.filename}
                  />
                ) : (
                  <a href={i.url} target="_blank" rel="noreferrer">
                    <img src={i.url} alt={i.filename} />
                  </a>
                )}
                <div>
                  <strong title={i.filename}>
                    {i.originalFilename || i.filename}
                  </strong>
                  <p>
                    {i.mimeType || "Image"} ·{" "}
                    {i.createdAt
                      ? new Date(i.createdAt).toLocaleDateString()
                      : "—"}
                  </p>
                  <p className="media-url">{i.url}</p>
                  <p>
                    {(i.size / 1024).toFixed(1)} KB ·{" "}
                    {i.referenced ? "In use" : "Unassigned"}
                  </p>
                  <div className="flex">
                    <button
                      className="text-link"
                      disabled={i.mediaType === "video" && !i.isPublished}
                      onClick={() => {
                        navigator.clipboard
                          .writeText(
                            new URL(
                              i.url,
                              import.meta.env.VITE_MEDIA_URL ||
                                import.meta.env.VITE_IMAGE_URL ||
                                window.location.origin,
                            ).href,
                          )
                          .then(
                            () => toast("URL copied"),
                            () => toast("Could not copy URL", true),
                          );
                      }}
                    >
                      Copy URL
                    </button>
                    {i.mediaType === "video" && (
                      <>
                        <button
                          className="text-link"
                          disabled={i.status === "deleting"}
                          onClick={() => setPreview(i)}
                        >
                          Preview
                        </button>
                        <button
                          className="text-link"
                          disabled={
                            i.status === "deleting" ||
                            (i.isPublished && i.referenced)
                          }
                          onClick={() => void publish(i)}
                        >
                          {i.isPublished ? "Unpublish" : "Publish"}
                        </button>
                      </>
                    )}
                    <a
                      className="text-link"
                      href={
                        i.mediaType === "video" && !i.isPublished
                          ? undefined
                          : i.url
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={14} />
                      Open
                    </a>
                    <button
                      className="text-link"
                      aria-label={"Delete " + i.filename}
                      disabled={i.referenced}
                      onClick={() => setDeleting(i)}
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <Pager pagination={rows.data?.pagination} onChange={setPage} />
      </section>
      {preview && (
        <Modal
          title={preview.originalFilename || preview.filename}
          onClose={() => setPreview(null)}
        >
          <video
            src={preview.isPublished ? preview.url : preview.previewUrl}
            controls
            playsInline
            preload="metadata"
            style={{ width: "100%" }}
          />
        </Modal>
      )}
      {deleting && (
        <Confirm
          title="Delete uploaded media?"
          text={
            "Permanently remove " +
            deleting.filename +
            "? This cannot be undone."
          }
          onClose={() => setDeleting(null)}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(deleting.id)}
        />
      )}
    </>
  );
}
