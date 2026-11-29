"use client";
import { useState } from "react";
import { Badge, Person, Icon } from "./workspace";
export type Row = Record<string, string>;
export function exportRows(rows: Row[], cols: string[]) {
  const quote = (s: string) =>
    '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  const csv = [cols, ...rows.map((r) => cols.map((c) => r[c] || ""))]
    .map((r) => r.map(quote).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "paymate-records.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const badges = [
  "Status",
  "Priority",
  "Risk",
  "Policy",
  "Severity",
  "Verification",
  "Execution",
];
export default function Grid({
  rows,
  columns,
  initial,
  filters = [],
  onView,
  action = "View",
  selectable = false,
}: {
  rows: Row[];
  columns: string[];
  initial: string[];
  filters?: string[];
  onView: (r: Row) => void;
  action?: string;
  selectable?: boolean;
}) {
  const [visible, setVisible] = useState(initial),
    [q, setQ] = useState(""),
    [f, setF] = useState<Row>({}),
    [panel, setPanel] = useState(""),
    [page, setPage] = useState(0),
    [sort, setSort] = useState(""),
    [desc, setDesc] = useState(false),
    [selected, setSelected] = useState<string[]>([]);
  const id = columns[0],
    date = columns.includes("Created") ? "Created" : "Timestamp";
  const matches = rows
    .filter(
      (r) =>
        Object.values(r).join(" ").toLowerCase().includes(q.toLowerCase()) &&
        filters.every((k) => !f[k] || r[k] === f[k]) &&
        (!f.from || r[date]?.slice(0, 10) >= f.from) &&
        (!f.to || r[date]?.slice(0, 10) <= f.to) &&
        (!f.min || Number(r.Amount?.replace(/[^\d.]/g, "")) >= Number(f.min)) &&
        (!f.max || Number(r.Amount?.replace(/[^\d.]/g, "")) <= Number(f.max)),
    )
    .sort((a, b) =>
      sort
        ? (desc ? -1 : 1) *
          a[sort].localeCompare(b[sort], "en", { numeric: true })
        : 0,
    );
  const last = Math.max(0, Math.ceil(matches.length / 8) - 1),
    current = Math.min(page, last),
    slice = matches.slice(current * 8, current * 8 + 8);
  function filter(k: string, v: string) {
    setF({ ...f, [k]: v });
    setPage(0);
  }
  return (
    <section className="panel gridpanel">
      <div className="tools">
        <input
          type="search"
          aria-label="Search records"
          placeholder="Search records…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <button
          aria-expanded={panel === "Filters"}
          onClick={() => setPanel(panel === "Filters" ? "" : "Filters")}
        >
          <Icon d="M3 6h18 M6 12h12 M9 18h6"/> Filters
          {Object.values(f).filter(Boolean).length > 0 && (
            <span className="filterBadge">{Object.values(f).filter(Boolean).length}</span>
          )}
        </button>
        <button onClick={() => setPanel(panel === "Columns" ? "" : "Columns")}>
          Columns
        </button>
        <button
          onClick={() =>
            exportRows(
              selected.length
                ? matches.filter((r) => selected.includes(r[id]))
                : matches,
              visible,
            )
          }
        >
          ↓ Export{selected.length ? " selected" : ""}
        </button>
      </div>
      {panel === "Filters" && (
        <div className="filterbar">
          {filters.map((k) => (
            <label key={k}>
              {k}
              <select
                value={f[k] || ""}
                onChange={(e) => filter(k, e.target.value)}
              >
                <option value="">All</option>
                {Array.from(new Set(rows.map((r) => r[k])))
                  .sort()
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>
          ))}
          {columns.includes(date) &&
            ["from", "to"].map((k) => (
              <label key={k}>
                Date {k}
                <input
                  type="date"
                  value={f[k] || ""}
                  onChange={(e) => filter(k, e.target.value)}
                />
              </label>
            ))}
          {columns.includes("Amount") &&
            ["min", "max"].map((k) => (
              <label key={k}>
                Amount {k}
                <input
                  type="number"
                  min="0"
                  value={f[k] || ""}
                  onChange={(e) => filter(k, e.target.value)}
                />
              </label>
            ))}
          <button onClick={() => setF({})}>Clear filters</button>
        </div>
      )}
      {panel === "Columns" && (
        <div className="filterbar">
          {columns.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={visible.includes(c)}
                disabled={c === id}
                onChange={() =>
                  setVisible(
                    columns.filter((k) =>
                      k === c ? !visible.includes(k) : visible.includes(k),
                    ),
                  )
                }
              />{" "}
              {c}
            </label>
          ))}
        </div>
      )}
      <div className="scroll" tabIndex={0} role="region" aria-label="Scrollable records table">
        <table>
          <thead>
            <tr>
              {selectable && (
                <th>
                  <input
                    aria-label="Select visible rows"
                    type="checkbox"
                    checked={
                      slice.length > 0 &&
                      slice.every((r) => selected.includes(r[id]))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? Array.from(
                              new Set([
                                ...selected,
                                ...slice.map((r) => r[id]),
                              ]),
                            )
                          : selected.filter(
                              (k) => !slice.some((r) => k === r[id]),
                            ),
                      )
                    }
                  />
                </th>
              )}
              {visible.map((k) => (
                <th key={k}>
                  <button
                    onClick={() => {
                      setDesc(sort === k && !desc);
                      setSort(k);
                    }}
                  >
                    {k}
                    {sort === k ? (desc ? " ↓" : " ↑") : ""}
                  </button>
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {slice.map((r) => (
              <tr key={r[id]}>
                {selectable && (
                  <td>
                    <input
                      aria-label={"Select " + r[id]}
                      type="checkbox"
                      checked={selected.includes(r[id])}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked
                            ? [...selected, r[id]]
                            : selected.filter((k) => k !== r[id]),
                        )
                      }
                    />
                  </td>
                )}
                {visible.map((k) => (
                  <td key={k}>
                    {k === "Customer" ? (
                      <Person name={r[k]} sub={r.Email} />
                    ) : badges.includes(k) ? (
                      <Badge value={r[k]} />
                    ) : k === id ? (
                      <b>{r[k]}</b>
                    ) : (
                      r[k]
                    )}
                  </td>
                ))}
                <td>
                  <button className="linkBtn" onClick={() => onView(r)}>
                    {action} ↗
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!matches.length && <p className="empty">No matching records.</p>}
      </div>
      <div className="pager">
        <small>
          {matches.length ? current * 8 + 1 : 0}–
          {Math.min(current * 8 + 8, matches.length)} of {matches.length}
        </small>
        <button disabled={!current} onClick={() => setPage(current - 1)}>
          ‹ Previous
        </button>
        <button
          disabled={current === last}
          onClick={() => setPage(current + 1)}
        >
          Next ›
        </button>
      </div>
    </section>
  );
}
