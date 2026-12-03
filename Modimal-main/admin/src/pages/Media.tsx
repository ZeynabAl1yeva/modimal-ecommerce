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
} from "../components/UI";
import { ImageEditor } from "../components/ImageEditor";
export function Media() {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [deleting, setDeleting] = useState<MediaType | null>(null);
  const toast = useToast(),
    cache = useQueryClient();
  const rows = useQuery({
    queryKey: ["media", search, page],
    queryFn: ({ signal }) =>
      api<MediaType[]>(
        "/uploads?" +
          new URLSearchParams({ search, page: String(page), limit: "24" }),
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
      toast("Image deleted");
    },
    onError: (e) => toast(message(e), true),
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ASSETS</span>
          <h1>Media library</h1>
          <p>
            A home for your catalog’s imagery. Referenced files are protected.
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
            Upload images above, or add them while editing your catalog.
          </Empty>
        ) : (
          <div className="media-grid">
            {rows.data.data.map((i) => (
              <article className="media-card" key={i.id}>
                <a href={i.url} target="_blank" rel="noreferrer">
                  <img src={i.url} alt={i.filename} />
                </a>
                <div>
                  <strong title={i.filename}>{i.filename}</strong>
                  <p>
                    {(i.size / 1024).toFixed(1)} KB ·{" "}
                    {i.referenced ? "In use" : "Unassigned"}
                  </p>
                  <div className="flex">
                    <a
                      className="text-link"
                      href={i.url}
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
      {deleting && (
        <Confirm
          title="Delete uploaded image?"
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
