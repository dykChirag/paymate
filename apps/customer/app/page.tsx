import Link from "next/link";
import CustomerIntake from "./customer-intake";


function Wave() {
  return (
    <svg
      className="wave"
      viewBox="0 0 1440 330"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="light">
          <stop stopColor="#4c6cff" />
          <stop offset=".22" stopColor="#51d1f6" />
          <stop offset=".48" stopColor="#3565ff" />
          <stop offset=".75" stopColor="#00bdf1" />
          <stop offset="1" stopColor="#6578ff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 76 }, (_, line) => {
        const phase = line / 75;
        const points = Array.from({ length: 481 }, (_, i) => {
          const x = i * 3;
          const envelope = 36 + 28 * Math.cos(x / 89);
          const y =
            115 +
            x * 0.065 +
            28 * Math.sin(x / 68) +
            envelope * Math.sin(x / 41 + phase * 4.8) +
            12 * Math.cos(x / 17 - phase * 3);
          return x + "," + y.toFixed(1);
        }).join(" ");
        return (
          <polyline
            key={line}
            points={points}
            fill="none"
            stroke="url(#light)"
            strokeOpacity=".57"
            strokeWidth=".9"
          />
        );
      })}
    </svg>
  );
}

export default function Home() {
  return (
    <div className="portal">
      <header>
        <a className="brand" href="#home" aria-label="Paymate.ai home">
          pay<span>mate</span>
          <small>.ai</small>
        </a>
        <button popoverTarget="guide" className="navLink">
          How it works
        </button>
        <Link href="/agent-lab">Policy lab</Link>
        <Link href="/docs">API docs</Link>
      </header>
      <main id="home">
        <Wave />
        <CustomerIntake />
      </main>
      <aside id="guide" popover="auto" aria-labelledby="guide-title">
        <button
          className="close"
          popoverTarget="guide"
          popoverTargetAction="hide"
          aria-label="Close help"
        >
          ×
        </button>
        <h2 id="guide-title">How it works</h2>
        <ol className="guideSteps">
          <li>
            <strong>Identify the issue</strong>
            <p>
              Enter your name and email, then choose the category and complaint
              type that best match your payment.
            </p>
          </li>
          <li>
            <strong>Add transaction details</strong>
            <p>
              Include the amount, date, merchant and transaction reference if
              you have them. You can skip details you don’t know.
            </p>
          </li>
          <li>
            <strong>Attach a payment screenshot</strong>
            <p>
              Describe what happened and select an image from your payment app
              showing the transaction. The order ID and transaction ID are read
              from that screenshot. Crop out unrelated account details.
            </p>
          </li>
          <li>
            <strong>Review your complaint</strong>
            <p>
              Give consent, then check your details and screenshot filename. Use
              Back to make changes. This preview stays in your tab and clears
              when you refresh.
            </p>
          </li>
        </ol>
      </aside>
    </div>
  );
}

