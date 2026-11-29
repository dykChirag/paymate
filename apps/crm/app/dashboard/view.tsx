"use client";
import {LoadingSurface} from "../presentation";
import Link from "next/link";
import { useState } from "react";
import { Badge, Person } from "../workspace";
import { money } from "../data";
import Details from "../details";
import { useDashboard } from "../remote";

function windowDates(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.now() + (index - (count - 1)) * 86400000);
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  });
}

function dayLabel(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default function Dashboard() {
  const { data, error, loading, reload } = useDashboard(),
    [days, setDays] = useState(7),
    [id, setId] = useState("");
  const metrics = data?.metrics,
    categories = data?.categories ?? [],
    approvals = data?.approvals ?? [],
    dates = windowDates(days),
    daily = dates.map(
      (date) =>
        data?.trends.find((row) => row.date === date) ?? {
          date,
          received: 0,
          resolved_from_cohort: 0,
        },
    ),
    peak = Math.max(1, ...daily.map((row) => row.received)),
    total = categories.reduce((sum, row) => sum + row.total, 0),
    colors = ["#164f88", "#078aad", "#38b7c8", "#82d5dc", "#c0e6ed"],
    high = approvals.filter((row) =>
      ["High", "Critical"].includes(row.priority),
    ).length;
  const coords = (resolved: boolean) =>
    daily.map((row, index) => [
      40 + (index * 510) / Math.max(days - 1, 1),
      146 -
        ((resolved ? row.resolved_from_cohort : row.received) * 110) / peak,
    ]);
  function line(resolved: boolean) {
    const pts = coords(resolved);
    return pts.reduce(
      (path, [x, y], index) =>
        index
          ? path +
            " C" +
            (x - 510 / Math.max(days - 1, 1) / 2) +
            " " +
            pts[index - 1][1] +
            " " +
            (x - 510 / Math.max(days - 1, 1) / 2) +
            " " +
            y +
            " " +
            x +
            " " +
            y
          : "M" + x + " " + y,
      "",
    );
  }
  const average = metrics?.avg_resolution_minutes;
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Operations overview</h1>
          <p>Monitor complaints, verified resolutions and approval requests.</p>
        </div>
      </div>
      {loading && <LoadingSurface label="Loading operations"/>}
      {error && (
        <p className="empty">
          {error} <button onClick={reload}>Retry</button>
        </p>
      )}
      {data && metrics && (
        <>
          <div className="metrics">
            {[
              ["Total complaints", metrics.total_complaints, "All recorded cases"],
              [
                "AI resolution rate",
                Number(metrics.ai_resolution_percent) + "%",
                "Resolved cases closed by the recorded agent",
              ],
              [
                "Pending approvals",
                metrics.pending_approvals,
                high + " high priority",
              ],
              [
                "Avg. resolution time",
                average === null || average === undefined
                  ? "—"
                  : Number(average).toFixed(1) + " min",
                "Resolved cases",
              ],
            ].map(([label, value, caption], index) => (
              <div key={label} className={"metric tone" + index}>
                <span>{label}</span>
                <strong>{value}</strong>
                <small>{caption}</small>
              </div>
            ))}
          </div>
          <div className="charts">
            <section className="panel">
              <div className="sectionHead">
                <h2>Complaint resolution trends</h2>
                <select
                  aria-label="Trend window"
                  value={days}
                  onChange={(e) => setDays(+e.target.value)}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={3}>Last 3 days</option>
                </select>
              </div>
              <div className="legend">
                ● Received　<span>● Resolved</span>
              </div>
              <svg
                className="trend"
                viewBox="0 0 585 180"
                role="img"
                aria-label={
                  "Daily received: " +
                  daily.map((row) => row.received).join(", ") +
                  ". Daily resolved: " +
                  daily.map((row) => row.resolved_from_cohort).join(", ")
                }
              >
                <defs>
                  <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#1588c7" stopOpacity=".3" />
                    <stop offset="1" stopColor="#1588c7" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[0, 1, 2, 3].map((n) => (
                  <g key={n}>
                    <path
                      d={"M40 " + (146 - n * 36.67) + "h510"}
                      stroke="#dbe5ed"
                      strokeDasharray="3 5"
                    />
                    <text x="10" y={150 - n * 36.67}>
                      {Math.round((n * peak) / 3)}
                    </text>
                  </g>
                ))}
                <path d={line(false) + " L550 146 H40Z"} fill="url(#area)" />
                {[false, true].map((resolved) => (
                  <path
                    key={String(resolved)}
                    d={line(resolved)}
                    stroke={resolved ? "#25a8ab" : "#1961a9"}
                    strokeWidth="3"
                    fill="none"
                  />
                ))}
                {daily.map((row, index) => (
                  <text
                    key={row.date}
                    x={40 + (index * 510) / Math.max(days - 1, 1)}
                    y="172"
                    textAnchor="middle"
                  >
                    {dayLabel(row.date)}
                  </text>
                ))}
              </svg>
            </section>
            <section className="panel">
              <div className="sectionHead">
                <h2>Complaint mix</h2>
              </div>
              <div className="mix">
                <div
                  className="donut"
                  style={{
                    background: total
                      ? "conic-gradient(" +
                        categories
                          .map((row, index) => {
                            const start =
                              (100 *
                                categories
                                  .slice(0, index)
                                  .reduce((sum, item) => sum + item.total, 0)) /
                              total;
                            const end = start + (100 * row.total) / total;
                            return (
                              colors[index % colors.length] +
                              " " +
                              start +
                              "% " +
                              end +
                              "%"
                            );
                          })
                          .join(",") +
                        ")"
                      : "var(--border)",
                  }}
                >
                  <div>
                    <strong>{total}</strong>
                    <small>cases</small>
                  </div>
                </div>
                <div>
                  {categories.map((row, index) => (
                    <Link
                      key={row.category}
                      href={
                        "/complaints?category=" +
                        encodeURIComponent(row.category)
                      }
                    >
                      <i
                        style={{ background: colors[index % colors.length] }}
                      />
                      {row.category}
                      <b>{row.total}</b>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </div>
          <section className="panel">
            <div className="sectionHead">
              <h2>Critical complaints requiring approval</h2>
              <Link href="/agent-actions?tab=Approvals">View all →</Link>
            </div>
            {approvals.length ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Case",
                        "Customer",
                        "Issue",
                        "Platform",
                        "Amount",
                        "Priority",
                        "Proposed action",
                        "",
                      ].map((label) => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {approvals.map((row) => (
                      <tr key={row.id}>
                        <td>{row.id}</td>
                        <td>
                          <Person name={row.name} />
                        </td>
                        <td>{row.issue}</td>
                        <td>{row.merchant}</td>
                        <td>{money(row.amount)}</td>
                        <td>
                          <Badge value={row.priority} />
                        </td>
                        <td>Review refund</td>
                        <td>
                          <button onClick={() => setId(row.id)}>Review</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty">No approvals waiting.</p>
            )}
          </section>
          <section className="panel">
            <div className="sectionHead">
              <h2>Category performance</h2>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Category",
                      "Total",
                      "AI resolved",
                      "Pending",
                      "Escalated",
                    ].map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {categories.map((row) => (
                    <tr key={row.category}>
                      <td>
                        <Link
                          href={
                            "/complaints?category=" +
                            encodeURIComponent(row.category)
                          }
                        >
                          {row.category} ↗
                        </Link>
                      </td>
                      <td>{row.total}</td>
                      <td>{row.ai_resolved}</td>
                      <td>{row.pending}</td>
                      <td>{row.escalated}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      {id && (
        <Details
          key={id}
          kind="complaint"
          id={id}
          first="Approval"
          close={() => setId("")}
          onSaved={reload}
        />
      )}
    </>
  );
}
