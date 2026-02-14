import "./App.css";
import { useEffect, useMemo, useState } from "react";

const STORAGE_KEYS = {
  form: "you-get-paid.form",
  chart: "you-get-paid.chart",
  theme: "theme-mode"
};

function readJSONStorage(key, fallbackValue) {
  if (typeof window === "undefined") {
    return fallbackValue;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallbackValue;
    }
    return JSON.parse(raw);
  } catch {
    return fallbackValue;
  }
}

function getTodayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getChartLabelsFromPaymentDate(paymentDateInput) {
  const parsedDate = new Date(`${paymentDateInput}T00:00:00`);
  const endDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const formatter = new Intl.DateTimeFormat("en-US", { month: "short" });

  return Array.from({ length: 14 }, (_, index) => {
    const current = new Date(endDate);
    current.setDate(endDate.getDate() - (13 - index));
    return `${formatter.format(current)} ${current.getDate()}`;
  });
}

function createBars(total, labels) {
  const safeTotal = Number.isFinite(total) ? Math.max(0, total) : 0;
  if (safeTotal === 0) {
    return labels.map((label) => ({ label, value: 0 }));
  }

  const count = labels.length;
  const maxIndex = Math.floor(Math.random() * count);
  const peakValue = safeTotal * (1 / 5 + Math.random() * (1 / 4 - 1 / 5));
  const remainder = Math.max(0, safeTotal - peakValue);
  const otherCount = Math.max(1, count - 1);
  const floor = Math.max(0, Math.min(remainder / otherCount, safeTotal * 0.012));
  const baseTotal = floor * otherCount;
  const distributable = Math.max(0, remainder - baseTotal);
  const otherCap = peakValue * 0.95;

  const values = Array.from({ length: count }, () => 0);
  values[maxIndex] = peakValue;

  const otherIndexes = Array.from({ length: count }, (_, index) => index).filter(
    (index) => index !== maxIndex
  );
  const smoothBase = Array.from({ length: count }, () => 1);
  smoothBase[0] = 0.7 + Math.random() * 0.6;
  for (let i = 1; i < count; i++) {
    const noise = 0.45 + Math.random() * 1.05;
    smoothBase[i] = Math.max(0.2, smoothBase[i - 1] * (0.55 + Math.random() * 0.4) + noise * 0.45);
  }

  const rawWeights = otherIndexes.map((index) => {
    const distance = Math.abs(index - maxIndex);
    const localBoost = 1 + 0.35 * Math.exp(-(distance * distance) / 8);
    const jitter = 0.85 + Math.random() * 0.5;
    return Math.max(0.08, smoothBase[index] * localBoost * jitter);
  });
  const weightSum = rawWeights.reduce((sum, weight) => sum + weight, 0);

  otherIndexes.forEach((index, i) => {
    const ratio = weightSum > 0 ? rawWeights[i] / weightSum : 1 / otherIndexes.length;
    values[index] = floor + distributable * ratio;
  });

  let overflow = 0;
  otherIndexes.forEach((index) => {
    if (values[index] > otherCap) {
      overflow += values[index] - otherCap;
      values[index] = otherCap;
    }
  });

  while (overflow > 1e-8) {
    const receivers = otherIndexes.filter((index) => values[index] < otherCap - 1e-8);
    if (receivers.length === 0) {
      values[maxIndex] += overflow;
      overflow = 0;
      break;
    }
    const chunk = overflow / receivers.length;
    let moved = 0;
    receivers.forEach((index) => {
      const room = otherCap - values[index];
      const add = Math.min(room, chunk);
      values[index] += add;
      moved += add;
    });
    overflow -= moved;
    if (moved <= 1e-8) {
      values[maxIndex] += overflow;
      overflow = 0;
    }
  }

  const diff = safeTotal - values.reduce((sum, value) => sum + value, 0);
  values[maxIndex] = Math.max(0, values[maxIndex] + diff);

  return labels.map((label, index) => ({
    label,
    value: values[index]
  }));
}

function getAxisMeta(maxValue) {
  const safeMax = Number.isFinite(maxValue) ? maxValue : 0;
  if (safeMax <= 0) {
    return {
      top: 40,
      ticks: [40, 30, 20, 10, 0]
    };
  }

  // Scale rounding unit by magnitude:
  // ~800K level => 40K multiples, ~8000K level => 400K multiples, etc.
  const scalePower = Math.max(0, Math.floor(Math.log10(safeMax)) - 2);
  const unit = 40 * 10 ** scalePower;
  const top = Math.max(unit, Math.ceil(safeMax / unit) * unit);
  const step = top / 4;

  return {
    top,
    ticks: [top, top - step, top - step * 2, top - step * 3, 0]
  };
}

function formatAxisLabel(value) {
  if (value === 0) return "0";
  if (value >= 1000) {
    const asMillion = value / 1000;
    return `${asMillion % 1 === 0 ? asMillion.toFixed(0) : asMillion.toFixed(1)}M`;
  }
  return `${value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)}K`;
}

function formatBarValue(value) {
  return `${value.toFixed(1)}K`;
}

export default function App() {
  const todayValue = useMemo(() => getTodayDateInputValue(), []);
  const initialForm = useMemo(() => {
    const cached = readJSONStorage(STORAGE_KEYS.form, null);
    return {
      amountInput: typeof cached?.amountInput === "string" ? cached.amountInput : "33.70",
      impressionsInput:
        typeof cached?.impressionsInput === "string" ? cached.impressionsInput : "834.8",
      twitterNameInput:
        typeof cached?.twitterNameInput === "string" ? cached.twitterNameInput : "elonmusk",
      paymentDateInput:
        typeof cached?.paymentDateInput === "string" ? cached.paymentDateInput : todayValue
    };
  }, [todayValue]);
  const [amountInput, setAmountInput] = useState(initialForm.amountInput);
  const [impressionsInput, setImpressionsInput] = useState(initialForm.impressionsInput);
  const [twitterNameInput, setTwitterNameInput] = useState(initialForm.twitterNameInput);
  const [paymentDateInput, setPaymentDateInput] = useState(initialForm.paymentDateInput);
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") {
      return "light";
    }
    const stored = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (stored === "dark" || stored === "light") {
      return stored;
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [paidHours] = useState(() => Math.floor(Math.random() * 14) + 10);
  const chartLabels = useMemo(
    () => getChartLabelsFromPaymentDate(paymentDateInput),
    [paymentDateInput]
  );
  const currentChartSignature = `${impressionsInput}::${paymentDateInput}`;
  const cachedChart = useMemo(() => readJSONStorage(STORAGE_KEYS.chart, null), []);
  const [chartData, setChartData] = useState(() => {
    if (
      cachedChart &&
      cachedChart.signature === currentChartSignature &&
      Array.isArray(cachedChart.chartData) &&
      cachedChart.chartData.length === 14
    ) {
      return cachedChart.chartData;
    }
    const initialTotal = Number.parseFloat(initialForm.impressionsInput);
    return createBars(initialTotal, getChartLabelsFromPaymentDate(initialForm.paymentDateInput));
  });
  const [chartSignature, setChartSignature] = useState(() => {
    if (
      cachedChart &&
      typeof cachedChart.signature === "string" &&
      cachedChart.signature === currentChartSignature &&
      Array.isArray(cachedChart.chartData)
    ) {
      return cachedChart.signature;
    }
    return "";
  });
  const profileUrl = "https://x.com/shengxj1";
  const replyTargetName = twitterNameInput.trim().replace(/^@+/, "") || "shengxj1";
  const replyTargetUrl = `https://x.com/${replyTargetName}`;

  const amountText = useMemo(() => {
    const parsed = Number.parseFloat(amountInput);
    const safeValue = Number.isFinite(parsed) ? parsed : 0;
    return `$${safeValue.toFixed(2)}`;
  }, [amountInput]);

  const axisMeta = useMemo(() => {
    const maxBar = chartData.reduce((max, item) => Math.max(max, item.value), 0);
    return getAxisMeta(maxBar);
  }, [chartData]);

  useEffect(() => {
    if (chartSignature === currentChartSignature) {
      return undefined;
    }
    const timer = setTimeout(() => {
      const parsed = Number.parseFloat(impressionsInput);
      const nextTotal = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
      setChartData(createBars(nextTotal, chartLabels));
      setChartSignature(currentChartSignature);
    }, 1000);

    return () => clearTimeout(timer);
  }, [impressionsInput, chartLabels, chartSignature, currentChartSignature]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(
      STORAGE_KEYS.form,
      JSON.stringify({
        amountInput,
        impressionsInput,
        twitterNameInput,
        paymentDateInput
      })
    );
  }, [amountInput, impressionsInput, twitterNameInput, paymentDateInput]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(
      STORAGE_KEYS.chart,
      JSON.stringify({
        signature: chartSignature || currentChartSignature,
        chartData
      })
    );
  }, [chartData, chartSignature, currentChartSignature]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const stored = window.localStorage.getItem("theme-mode");
    if (stored === "dark" || stored === "light") {
      return undefined;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event) => {
      setTheme(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", handleChange);
    return () => {
      media.removeEventListener("change", handleChange);
    };
  }, []);

  return (
    <main className={`page icon-stroke-175 theme-${theme}`}>
      <div className="input-wrap">
        <div className="input-row">
          <div className="input-field">
            <label htmlFor="amount">Amount ($)</label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              value={amountInput}
              onChange={(event) => {
                setAmountInput(event.target.value);
              }}
              placeholder="338.70"
            />
          </div>
          <div className="input-field">
            <label htmlFor="impressions">Impressions (K)</label>
            <div className="input-with-unit">
              <input
                id="impressions"
                type="number"
                step="0.1"
                min="0"
                value={impressionsInput}
                onChange={(event) => {
                  setImpressionsInput(event.target.value);
                }}
                placeholder="42.8"
              />
            </div>
          </div>
          <div className="input-field input-field-name">
            <label htmlFor="twitter-name">Your Twitter</label>
            <input
              id="twitter-name"
              type="text"
              value={twitterNameInput}
              onChange={(event) => {
                setTwitterNameInput(event.target.value);
              }}
              placeholder="demo_account"
            />
          </div>
          <div className="input-field input-field-date">
            <label htmlFor="payment-date">Payment date</label>
            <input
              id="payment-date"
              type="date"
              value={paymentDateInput}
              onChange={(event) => {
                setPaymentDateInput(event.target.value);
              }}
            />
          </div>
          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => {
              setTheme((prev) => {
                const next = prev === "dark" ? "light" : "dark";
                if (typeof window !== "undefined") {
                  window.localStorage.setItem("theme-mode", next);
                }
                return next;
              });
            }}
          >
            {theme === "dark" ? (
              <svg viewBox="0 0 24 24" role="img" aria-hidden="true" className="theme-icon active">
                <path d="M12 4a1 1 0 0 1 1 1v1.3a1 1 0 1 1-2 0V5a1 1 0 0 1 1-1zm0 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 4.7a1 1 0 0 1 1 1V23a1 1 0 1 1-2 0v-1.3a1 1 0 0 1 1-1zM4 12a1 1 0 0 1 1-1h1.3a1 1 0 1 1 0 2H5a1 1 0 0 1-1-1zm12.7 0a1 1 0 0 1 1-1H19a1 1 0 1 1 0 2h-1.3a1 1 0 0 1-1-1zM6.34 6.34a1 1 0 0 1 1.42 0l.92.92a1 1 0 0 1-1.42 1.42l-.92-.92a1 1 0 0 1 0-1.42zm9.98 9.98a1 1 0 0 1 1.42 0l.92.92a1 1 0 0 1-1.42 1.42l-.92-.92a1 1 0 0 1 0-1.42zM6.34 17.66a1 1 0 0 1 0-1.42l.92-.92a1 1 0 1 1 1.42 1.42l-.92.92a1 1 0 0 1-1.42 0zm9.98-9.98a1 1 0 0 1 0-1.42l.92-.92a1 1 0 0 1 1.42 1.42l-.92.92a1 1 0 0 1-1.42 0z"></path>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" role="img" aria-hidden="true" className="theme-icon active">
                <path d="M21 14.5A8.5 8.5 0 1 1 9.5 3a1 1 0 0 1 .93 1.54 6.5 6.5 0 0 0 9.03 9.03A1 1 0 0 1 21 14.5z"></path>
              </svg>
            )}
          </button>
        </div>
        <p className="disclaimer">
          Impressions being 2 to 25 times the Amount is generally considered reasonable.
        </p>
      </div>
      <section className="reply-card" aria-label="Social reply demo preview">
        <div className="reply-top-icons" aria-hidden="true">
          <span>
            <svg viewBox="0 0 33 32" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-1xvli5t r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd"><g><path d="M12.745 20.54l10.97-8.19c.539-.4 1.307-.244 1.564.38 1.349 3.288.746 7.241-1.938 9.955-2.683 2.714-6.417 3.31-9.83 1.954l-3.728 1.745c5.347 3.697 11.84 2.782 15.898-1.324 3.219-3.255 4.216-7.692 3.284-11.693l.008.009c-1.351-5.878.332-8.227 3.782-13.031L33 0l-4.54 4.59v-.014L12.743 20.544m-2.263 1.987c-3.837-3.707-3.175-9.446.1-12.755 2.42-2.449 6.388-3.448 9.852-1.979l3.72-1.737c-.67-.49-1.53-1.017-2.515-1.387-4.455-1.854-9.789-.931-13.41 2.728-3.483 3.523-4.579 8.94-2.697 13.561 1.405 3.454-.899 5.898-3.22 8.364C1.49 30.2.666 31.074 0 32l10.478-9.466"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"></path></g></svg>
          </span>
        </div>
        <div className="reply-main">
          <a className="avatar-link" href={profileUrl} target="_blank" rel="noreferrer">
            <div className="avatar" aria-hidden="true">
              <img src="/shengxj.jpg" alt="" />
            </div>
          </a>
          <div className="reply-content">
            <p className="reply-meta">
              <a className="name-link" href={profileUrl} target="_blank" rel="noreferrer">
                <span className="name">花果山大圣</span>
              </a>{" "}
              <span className="verified">
                <svg viewBox="0 0 22 22" aria-label="Verified account" role="img" class="r-4qtqp9 r-yyyyoo r-1xvli5t r-bnwqim r-lrvibr r-m6rgpd r-1cvl2hr r-f9ja8p r-og9te1 r-3t4u6i" data-testid="icon-verified"><g><path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"></path></g></svg>
              </span>{" "}
              <a className="handle-link" href={profileUrl} target="_blank" rel="noreferrer">
                <span className="handle">@shengxj1 · {paidHours}h</span>
              </a>
            </p>
            <p className="replying">
              Replying to{" "}
              <a className="replying-link" href={replyTargetUrl} target="_blank" rel="noreferrer">
                <span>@{replyTargetName}</span>
              </a>
            </p>
            <p className="reply-text">Sending this to my group chat!</p>
          </div>
        </div>
        <div className="reply-actions">
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"></path></g></svg>
            894</span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z"></path></g></svg>

            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"></path></g></svg>

          </span>
        </div>
      </section>
      <section className="tweet-notice" aria-label="Payment notification demo preview">
        <div className="icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="confetti-icon">
            <g>
              <path d="M8.18 5.317c-.067.067-.118.148-.16.236l-.006-.005-6.722 15.145.006.006c-.125.24.084.732.51 1.16.428.427.92.636 1.16.51l.007.007 15.145-6.722-.005-.005c.088-.042.17-.093.237-.16.937-.937-.582-3.973-3.39-6.782-2.81-2.81-5.845-4.328-6.782-3.39z" fill="#E0245E"></path>
              <path d="M15.005 8.66c2.8 2.8 4.353 5.785 3.47 6.668-.883.883-3.868-.67-6.67-3.47-2.8-2.8-4.352-5.786-3.47-6.67.884-.882 3.87.672 6.67 3.472z" fill="#A01744"></path>
              <path d="M15.186 12.756c-.176 0-.35-.077-.47-.225-.206-.258-.164-.635.095-.842.132-.105 3.25-2.553 7.653-1.923.328.047.556.35.51.678-.048.328-.35.557-.68.508-3.89-.552-6.705 1.652-6.732 1.674-.11.09-.243.132-.374.132z" fill="#FFAD1F"></path>
              <path d="M20.177 14.654c1.182-.334 1.998.194 2.193.886.194.692-.227 1.568-1.408 1.9-.46.13-.6.35-.58.42.02.07.254.187.714.057 1.182-.332 1.998.195 2.192.887.196.692-.227 1.567-1.41 1.9-.46.13-.6.35-.58.42.02.07.254.187.716.058.318-.09.65.096.74.414.088.32-.098.65-.417.74-1.18.332-1.998-.194-2.193-.887-.194-.693.227-1.567 1.41-1.9.46-.13.6-.35.58-.42-.02-.07-.253-.188-.714-.058-1.183.333-1.998-.193-2.193-.886-.195-.692.227-1.566 1.41-1.9.46-.13.6-.35.58-.42-.02-.07-.253-.187-.715-.057-.32.09-.65-.097-.74-.415-.09-.32.096-.652.415-.74zM3.864 10.42c-.057 0-.115-.01-.173-.026-.316-.096-.496-.43-.4-.747.68-2.262 1.295-5.87.54-6.812-.087-.106-.214-.21-.507-.19-.563.044-.51 1.23-.508 1.242.025.33-.223.618-.553.643-.335.02-.618-.223-.642-.553-.062-.827.195-2.42 1.613-2.526.633-.047 1.16.173 1.53.635 1.42 1.77-.02 6.897-.325 7.907-.078.26-.317.427-.574.427z" fill="#794BC4"></path>
              <circle cx="1.826" cy="12.857" fill="#FFAD1F" r="1.076"></circle>
              <circle cx="17.702" cy="6.814" fill="#E0245E" r=".899"></circle>
              <circle cx="15.628" cy="20.377" fill="#DF235F" r="1.064"></circle>
              <circle cx="21.878" cy="5.9" fill="#FFAD1F" r="1.004"></circle>
              <circle cx="18.458" cy="2.733" fill="#E0245E" r="1.199"></circle>
              <path d="M12.313 8.463c-.12.096-.275.147-.44.13-.52-.057-.958-.238-1.264-.524-.325-.304-.485-.71-.442-1.117.077-.714.794-1.37 2.016-1.238.476.05.688-.102.695-.175.007-.073-.167-.268-.642-.32-.52-.055-.958-.236-1.265-.522-.324-.303-.485-.71-.44-1.116.078-.715.794-1.37 2.015-1.238.347.037.53-.034.606-.08.062-.04.087-.075.09-.096.006-.072-.166-.267-.643-.32-.328-.035-.567-.33-.53-.66.035-.328.33-.566.66-.53 1.22.13 1.782.924 1.705 1.64-.077.714-.794 1.37-2.016 1.237-.347-.038-.53.034-.607.08-.06.037-.087.074-.09.094-.007.072.167.267.643.318 1.22.132 1.782.925 1.705 1.64-.076.715-.793 1.37-2.014 1.238-.347-.037-.53.035-.606.08-.062.04-.086.075-.088.096-.008.073.166.267.642.32.33.035.568.33.53.66-.02.163-.102.304-.22.4z" fill="#FFAD1F"></path>
            </g>
          </svg>
        </div>
        <div className="content">
          <p className="title">
            You got paid! <span>· {paidHours}h</span>
          </p>
          <p className="desc">{amountText} has been deposited into your account.</p>
        </div>
      </section>

      <section className="reply-card" aria-label="Social reply demo preview">
        <div className="reply-top-icons" aria-hidden="true">
          <span>
            <svg viewBox="0 0 33 32" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-1xvli5t r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd"><g><path d="M12.745 20.54l10.97-8.19c.539-.4 1.307-.244 1.564.38 1.349 3.288.746 7.241-1.938 9.955-2.683 2.714-6.417 3.31-9.83 1.954l-3.728 1.745c5.347 3.697 11.84 2.782 15.898-1.324 3.219-3.255 4.216-7.692 3.284-11.693l.008.009c-1.351-5.878.332-8.227 3.782-13.031L33 0l-4.54 4.59v-.014L12.743 20.544m-2.263 1.987c-3.837-3.707-3.175-9.446.1-12.755 2.42-2.449 6.388-3.448 9.852-1.979l3.72-1.737c-.67-.49-1.53-1.017-2.515-1.387-4.455-1.854-9.789-.931-13.41 2.728-3.483 3.523-4.579 8.94-2.697 13.561 1.405 3.454-.899 5.898-3.22 8.364C1.49 30.2.666 31.074 0 32l10.478-9.466"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"></path></g></svg>
          </span>
        </div>
        <div className="reply-main">
          <a className="avatar-link" href={profileUrl} target="_blank" rel="noreferrer">
            <div className="avatar" aria-hidden="true">
              <img src="/shengxj.jpg" alt="" />
            </div>
          </a>
          <div className="reply-content">
            <p className="reply-meta">
              <a className="name-link" href={profileUrl} target="_blank" rel="noreferrer">
                <span className="name">花果山大圣</span>
              </a>{" "}
              <span className="verified">
                <svg viewBox="0 0 22 22" aria-label="Verified account" role="img" class="r-4qtqp9 r-yyyyoo r-1xvli5t r-bnwqim r-lrvibr r-m6rgpd r-1cvl2hr r-f9ja8p r-og9te1 r-3t4u6i" data-testid="icon-verified"><g><path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"></path></g></svg>
              </span>{" "}
              <a className="handle-link" href={profileUrl} target="_blank" rel="noreferrer">
                <span className="handle">@shengxj1 · {paidHours + 1}h</span>
              </a>
            </p>
            <p className="replying">
              Replying to{" "}
              <a className="replying-link" href={replyTargetUrl} target="_blank" rel="noreferrer">
                <span>@{replyTargetName}</span>
              </a>
            </p>
            <p className="reply-text">Congratulations!</p>
          </div>
        </div>
        <div className="reply-actions">
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"></path></g></svg>

          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"></path></g></svg>
            1.8K</span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z"></path></g></svg>

            <svg viewBox="0 0 24 24" aria-hidden="true" class="r-4qtqp9 r-yyyyoo r-dnmrzs r-bnwqim r-lrvibr r-m6rgpd r-1xvli5t r-1hdv0qi"><g><path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"></path></g></svg>

          </span>
        </div>
      </section>

      <section className="account-overview" aria-label="Account overview chart mockup">
        <div className="overview-top">
          <h2>Account overview</h2>
          <div className="overview-ranges">
            <button type="button" className="calendar-btn" aria-label="Open date picker">
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img">
                <path d="M7 4V3h2v1h6V3h2v1h1.5C19.89 4 21 5.12 21 6.5v12c0 1.38-1.11 2.5-2.5 2.5h-13C4.12 21 3 19.88 3 18.5v-12C3 5.12 4.12 4 5.5 4H7zm0 2H5.5c-.27 0-.5.22-.5.5v12c0 .28.23.5.5.5h13c.28 0 .5-.22.5-.5v-12c0-.28-.22-.5-.5-.5H17v1h-2V6H9v1H7V6zm0 6h2v-2H7v2zm0 4h2v-2H7v2zm4-4h2v-2h-2v2zm0 4h2v-2h-2v2zm4-4h2v-2h-2v2z"></path>
              </svg>
            </button>
            <button type="button" className="range-pill">
              7D
            </button>
            <button type="button" className="range-pill active">
              2W
            </button>
            <button type="button" className="range-pill">
              4W
            </button>
            <button type="button" className="range-pill">
              3M
            </button>
            <button type="button" className="range-pill">
              1Y
            </button>
            <button type="button" className="calendar-btn" aria-label="Export data">
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img">
                <path d="M11.99 16l-5.7-5.7L7.7 8.88l3.29 3.3V2.59h2v9.59l3.3-3.3 1.41 1.42-5.71 5.7zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"></path>
              </svg>
            </button>
          </div>
        </div>

        <div className="overview-panel">
          <div className="overview-controls">
            <div className="metric-box primary">
              Impressions
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img" className="metric-chevron" aria-hidden="true">
                <path d="M3.543 8.96l1.414-1.42L12 14.59l7.043-7.05 1.414 1.42L12 17.41 3.543 8.96z"></path>
              </svg>
            </div>
            <div className="metric-box muted">
              Select secondary metric
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img" className="metric-chevron" aria-hidden="true">
                <path d="M3.543 8.96l1.414-1.42L12 14.59l7.043-7.05 1.414 1.42L12 17.41 3.543 8.96z"></path>
              </svg>
            </div>
            <div className="metric-box small">
              Daily
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img" className="metric-chevron" aria-hidden="true">
                <path d="M3.543 8.96l1.414-1.42L12 14.59l7.043-7.05 1.414 1.42L12 17.41 3.543 8.96z"></path>
              </svg>
            </div>
            <div className="metric-box small">
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img" className="metric-leading-icon" aria-hidden="true">
                <path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"></path>
              </svg>
              Bar
              <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" role="img" className="metric-chevron" aria-hidden="true">
                <path d="M3.543 8.96l1.414-1.42L12 14.59l7.043-7.05 1.414 1.42L12 17.41 3.543 8.96z"></path>
              </svg>
            </div>
          </div>

          <div className="chart-wrap">
            <div className="y-axis">
              {axisMeta.ticks.map((tick) => (
                <span key={tick}>{formatAxisLabel(tick)}</span>
              ))}
            </div>
            <div className="bars-grid">
              <div className="grid-lines" aria-hidden="true">
                <span></span>
                <span></span>
                <span></span>
                <span></span>
                <span></span>
              </div>
              <div className="bars">
                {chartData.map((item, index) => (
                  <div className="bar-item" key={`${item.label}-${index}`}>
                    <div
                      className="bar"
                      title={`${item.label}: ${formatBarValue(item.value)}`}
                      style={{ height: `${(item.value / axisMeta.top) * 270}px` }}
                    ></div>
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="social-links">
        <a
          className="social-icon-link"
          href="https://x.com/shengxj1"
          target="_blank"
          rel="noreferrer"
          aria-label="Open X profile"
        >
          <svg viewBox="0 0 24 24" role="img" aria-hidden="true">
            <path d="M18.901 1.153h3.68l-8.036 9.185L24 22.847h-7.406l-5.8-7.594-6.646 7.594H.468l8.595-9.823L0 1.153h7.594l5.243 6.932 6.064-6.932zm-1.291 19.492h2.04L6.486 3.24H4.297L17.61 20.645z"></path>
          </svg>
        </a>
        <a
          className="social-icon-link"
          href="https://www.youtube.com/@shengxj"
          target="_blank"
          rel="noreferrer"
          aria-label="Open YouTube channel"
        >
          <svg viewBox="0 0 24 24" role="img" aria-hidden="true">
            <path d="M23.498 6.186a2.99 2.99 0 0 0-2.103-2.115C19.538 3.5 12 3.5 12 3.5s-7.538 0-9.395.571A2.99 2.99 0 0 0 .502 6.186C0 8.054 0 12 0 12s0 3.946.502 5.814a2.99 2.99 0 0 0 2.103 2.115C4.462 20.5 12 20.5 12 20.5s7.538 0 9.395-.571a2.99 2.99 0 0 0 2.103-2.115C24 15.946 24 12 24 12s0-3.946-.502-5.814zM9.6 15.568V8.432L15.818 12 9.6 15.568z"></path>
          </svg>
        </a>
        <a
          className="social-icon-link"
          href="https://github.com/shengxinjing/"
          target="_blank"
          rel="noreferrer"
          aria-label="Open GitHub profile"
        >
          <svg viewBox="0 0 24 24" role="img" aria-hidden="true">
            <path d="M12 .5a11.5 11.5 0 0 0-3.637 22.41c.575.106.784-.25.784-.555 0-.273-.01-1-.015-1.962-3.19.694-3.863-1.537-3.863-1.537-.522-1.326-1.275-1.68-1.275-1.68-1.042-.712.079-.697.079-.697 1.152.081 1.758 1.183 1.758 1.183 1.024 1.755 2.686 1.248 3.341.954.104-.742.401-1.248.729-1.535-2.546-.29-5.223-1.273-5.223-5.665 0-1.251.447-2.274 1.18-3.076-.118-.289-.511-1.455.112-3.034 0 0 .963-.308 3.155 1.175a10.97 10.97 0 0 1 5.746 0c2.191-1.483 3.152-1.175 3.152-1.175.625 1.579.232 2.745.114 3.034.735.802 1.178 1.825 1.178 3.076 0 4.403-2.681 5.372-5.235 5.656.412.355.779 1.055.779 2.126 0 1.535-.014 2.773-.014 3.15 0 .308.207.667.79.554A11.5 11.5 0 0 0 12 .5z"></path>
          </svg>
        </a>
      </div>
    </main>
  );
}
