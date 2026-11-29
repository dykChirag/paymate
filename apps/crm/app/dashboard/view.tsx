"use client";
import Link from "next/link";
import { useState } from "react";
import { useDesk, Badge, Person } from "../workspace";
import { categories, money } from "../data";
import Details from "../details";
export default function Dashboard() {
  const { rows } = useDesk(),
    [days, setDays] = useState(7),
    [id, setId] = useState("");
  const set = rows.filter((c) => Number(c.date.slice(-2)) > 29 - days),
    resolved = set.filter((c) => c.status === "Resolved"),
    pending = set.filter((c) => c.status === "Awaiting approval");
  const previous = rows.filter(c => Number(c.date.slice(-2)) <= 29-days && Number(c.date.slice(-2)) > 29-days*2).length;
  const counts = categories.map(
      (k) => set.filter((c) => c.category === k).length,
    ),
    colors = ["#164f88", "#078aad", "#38b7c8", "#82d5dc", "#c0e6ed"];
  
  const daily = Array.from({ length: days }, (_, i) =>
      set.filter((c) => Number(c.date.slice(-2)) === 30 - days + i),
    ),
    peak = Math.max(1, ...daily.map((a) => a.length));
  const coords = (verified: boolean) =>
    daily.map((a, i) => [
      40 + (i * 510) / (days - 1),
      146 -
        ((verified
          ? a.filter((c) => c.status === "Resolved").length
          : a.length) *
          110) /
          peak,
    ]);
  function line(verified: boolean) {
    const pts = coords(verified);
    return pts.reduce(
      (s, [x, y], i) =>
        i
          ? s +
            " C" +
            (x - 510 / (days - 1) / 2) +
            " " +
            pts[i - 1][1] +
            " " +
            (x - 510 / (days - 1) / 2) +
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
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Operations overview</h1>
          <p>Monitor complaints, verified resolutions and approval requests.</p>
        </div>
        <select
          aria-label="Dashboard period"
          value={days}
          onChange={(e) => setDays(+e.target.value)}
        >
          <option value={7}>Last 7 days</option>
          <option value={3}>Last 3 days</option>
        </select>
      </div>
      <div className="metrics">
        {[
          ["Total complaints", set.length, previous ? Math.round((set.length / previous - 1)*100) + "% vs previous period" : "Cases received"],
          [
            "AI resolution rate",
            Math.round(
              (100 * resolved.filter((c) => c.resolution === "AI").length) /
                set.length,
            ) + "%",
            "Verified autonomous cases",
          ],
          [
            "Pending approvals",
            pending.length,
            pending.filter((c) => ["High", "Critical"].includes(c.priority))
              .length + " high priority",
          ],
          [
            "Avg. resolution time",
            resolved.length
              ? (
                  resolved.reduce(
                    (s, c) => s + c.resolutionMinutes,
                    0,
                  ) / resolved.length
                ).toFixed(1) + " min"
              : "—",
            "Across verified demo cases",
          ],
        ].map(([label, v, caption], i) => (
          <div key={label} className={"metric tone" + i}>
            <span>{label}</span>
            <strong>{v}</strong>
            <small>{caption}</small>
          </div>
        ))}
      </div>
      <div className="charts">
        <section className="panel">
          <div className="sectionHead">
            <h2>Complaint resolution trends</h2>
            <small>November 2026</small>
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
              daily.map((a) => a.length).join(", ") +
              ". Daily resolved: " +
              daily
                .map((a) => a.filter((c) => c.status === "Resolved").length)
                .join(", ")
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
            {[false, true].map((v) => (
              <path
                key={String(v)}
                d={line(v)}
                stroke={v ? "#25a8ab" : "#1961a9"}
                strokeWidth="3"
                fill="none"
              />
            ))}
            {daily.map((_, i) => (
              <text
                key={i}
                x={40 + (i * 510) / (days - 1)}
                y="172"
                textAnchor="middle"
              >
                {30 - days + i} Nov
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
                background:
                  "conic-gradient(" +
                  counts
                    .map((n, i) => {
                      const start = 100 * counts.slice(0,i).reduce((total,value)=>total+value,0) / set.length;
                      const sum = start + (100 * n) / set.length;
                      return colors[i] + " " + start + "% " + sum + "%";
                    })
                    .join(",") +
                  ")",
              }}
            >
              <div>
                <strong>{set.length}</strong>
                <small>cases</small>
              </div>
            </div>
            <div>
              {categories.map((k, i) => (
                <Link
                  key={k}
                  href={"/complaints?category=" + encodeURIComponent(k)}
                >
                  <i style={{ background: colors[i] }} />
                  {k}
                  <b>{counts[i]}</b>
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
                  "Waiting",
                  "",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pending.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>
                    <Person name={c.name} />
                  </td>
                  <td>{c.issue}</td>
                  <td>{c.merchant}</td>
                  <td>{money(c.amount)}</td>
                  <td>
                    <Badge value={c.priority} />
                  </td>
                  <td>Review refund</td>
                  <td>{c.wait} min</td>
                  <td>
                    <button onClick={() => setId(c.id)}>Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((k) => {
                const a = set.filter((c) => c.category === k);
                return (
                  <tr key={k}>
                    <td>
                      <Link
                        href={"/complaints?category=" + encodeURIComponent(k)}
                      >
                        {k} ↗
                      </Link>
                    </td>
                    <td>{a.length}</td>
                    <td>{a.filter((c) => c.resolution === "AI").length}</td>
                    <td>
                      {
                        a.filter(
                          (c) =>
                            !["Resolved", "Escalated", "Rejected"].includes(
                              c.status,
                            ),
                        ).length
                      }
                    </td>
                    <td>{a.filter((c) => c.status === "Escalated").length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {id && (
        <Details
          kind="complaint"
          id={id}
          first="Approval"
          close={() => setId("")}
        />
      )}
    </>
  );
}


