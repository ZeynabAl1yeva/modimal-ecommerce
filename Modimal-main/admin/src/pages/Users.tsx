import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, message } from "../services/api";
import type { User } from "../types";
import {
  SearchInput,
  Loading,
  ErrorState,
  Empty,
  Pager,
} from "../components/UI";
export function Users() {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const rows = useQuery({
    queryKey: ["users", search, page],
    queryFn: ({ signal }) =>
      api<User[]>(
        "/users?" +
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
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">PEOPLE</span>
          <h1>Users</h1>
          <p>
            Your registered community. Account roles are managed only through
            the local CLI.
          </p>
        </div>
      </div>
      <section className="panel">
        <div className="toolbar">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name or email…"
          />
          <span className="muted">Read-only access</span>
        </div>
        {rows.isLoading ? (
          <Loading />
        ) : rows.isError ? (
          <ErrorState
            text={message(rows.error)}
            retry={() => void rows.refetch()}
          />
        ) : !rows.data?.data.length ? (
          <Empty title="No users found" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {rows.data.data.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div className="flex">
                        <div className="avatar">
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <strong>{u.name}</strong>
                      </div>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <span
                        className={
                          "badge " + (u.role === "admin" ? "" : "neutral")
                        }
                      >
                        {u.role}
                      </span>
                    </td>
                    <td>
                      {u.createdAt
                        ? new Date(u.createdAt).toLocaleDateString()
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager pagination={rows.data?.pagination} onChange={setPage} />
      </section>
    </>
  );
}
