import { forwardRef, useImperativeHandle, useRef } from 'react';
import { getPressureStressState, TOTAL_SPECIMENS } from '../ocean/specimens';
import type { BathysphereTelemetry } from '../ocean/telemetry';

export interface TelemetryHudHandle {
  updateTelemetry: (t: BathysphereTelemetry) => void;
}

interface TelemetryHudProps {
  zoneName: string;
  loggedCount: number;
}

export const TelemetryHud = forwardRef<TelemetryHudHandle, TelemetryHudProps>(
  function TelemetryHud({ zoneName, loggedCount }, ref) {
    const hudPanelRef = useRef<HTMLElement | null>(null);
    const depthRef = useRef<HTMLSpanElement | null>(null);
    const pressureRef = useRef<HTMLSpanElement | null>(null);
    const pressureValueWrapRef = useRef<HTMLElement | null>(null);
    const tempRef = useRef<HTMLSpanElement | null>(null);
    const sunlightRef = useRef<HTMLSpanElement | null>(null);

    const stressWrapRef = useRef<HTMLDivElement | null>(null);
    const stressLabelRef = useRef<HTMLSpanElement | null>(null);
    const stressBarRef = useRef<HTMLDivElement | null>(null);

    const mDepthRef = useRef<HTMLSpanElement | null>(null);
    const mPressureRef = useRef<HTMLSpanElement | null>(null);
    const mTempRef = useRef<HTMLSpanElement | null>(null);
    const mSunlightRef = useRef<HTMLSpanElement | null>(null);
    const mWarnRef = useRef<HTMLSpanElement | null>(null);

    useImperativeHandle(ref, () => ({
      updateTelemetry(t: BathysphereTelemetry) {
        const formattedDepth = Math.round(t.depthMeters).toLocaleString('en-US');
        const formattedPressure =
          t.pressureAtm < 10
            ? t.pressureAtm.toFixed(1)
            : Math.round(t.pressureAtm).toLocaleString('en-US');
        const formattedTemp = t.waterTempC.toFixed(1);
        const formattedSunlight =
          t.sunlightPct >= 10
            ? Math.round(t.sunlightPct).toString()
            : t.sunlightPct >= 0.1
            ? t.sunlightPct.toFixed(1)
            : '0';

        if (depthRef.current) depthRef.current.textContent = formattedDepth;
        if (pressureRef.current) pressureRef.current.textContent = formattedPressure;
        if (tempRef.current) tempRef.current.textContent = formattedTemp;
        if (sunlightRef.current) sunlightRef.current.textContent = formattedSunlight;

        if (mDepthRef.current) mDepthRef.current.textContent = `${formattedDepth} m`;
        if (mPressureRef.current) mPressureRef.current.textContent = `${formattedPressure} ATM`;
        if (mTempRef.current) mTempRef.current.textContent = `${formattedTemp} °C`;
        if (mSunlightRef.current) mSunlightRef.current.textContent = `${formattedSunlight} %`;

        const stress = getPressureStressState(t.depthMeters);

        if (hudPanelRef.current) {
          hudPanelRef.current.style.borderColor =
            stress.level === 'critical'
              ? 'rgba(251, 113, 133, 0.55)'
              : stress.level === 'elevated'
              ? 'rgba(245, 158, 11, 0.45)'
              : 'rgba(255, 255, 255, 0.1)';
          hudPanelRef.current.style.boxShadow =
            stress.level === 'critical'
              ? '0 0 24px rgba(244, 63, 94, 0.22)'
              : stress.level === 'elevated'
              ? '0 0 18px rgba(245, 158, 11, 0.14)'
              : 'none';
        }

        if (pressureValueWrapRef.current) {
          pressureValueWrapRef.current.style.color =
            stress.level === 'critical'
              ? '#fda4af'
              : stress.level === 'elevated'
              ? '#fcd34d'
              : '#ffffff';
        }

        if (stressWrapRef.current && stressLabelRef.current && stressBarRef.current) {
          if (stress.level === 'nominal') {
            stressWrapRef.current.style.display = 'none';
          } else {
            stressWrapRef.current.style.display = 'block';
            stressLabelRef.current.textContent =
              stress.level === 'critical'
                ? `▲ PRESSURE WARNING: ${formattedPressure} ATM`
                : `▲ HULL STRESS: ${Math.round(stress.stressRatio * 100)}%`;
            stressLabelRef.current.style.color =
              stress.level === 'critical' ? '#fda4af' : '#fcd34d';
            stressBarRef.current.style.width = `${Math.max(12, Math.round(stress.stressRatio * 100))}%`;
            stressBarRef.current.style.backgroundColor =
              stress.level === 'critical' ? '#fb7185' : '#f59e0b';
          }
        }

        if (mWarnRef.current && mPressureRef.current) {
          if (stress.level === 'nominal') {
            mWarnRef.current.style.display = 'none';
            mPressureRef.current.style.color = '#ffffff';
          } else {
            mWarnRef.current.style.display = 'inline';
            mWarnRef.current.textContent =
              stress.level === 'critical' ? '▲ WARN' : '▲ LOAD';
            mWarnRef.current.style.color =
              stress.level === 'critical' ? '#fda4af' : '#fcd34d';
            mPressureRef.current.style.color =
              stress.level === 'critical' ? '#fda4af' : '#fcd34d';
          }
        }
      },
    }));

    const loggedPct = Math.round((loggedCount / TOTAL_SPECIMENS) * 100);

    return (
      <>
        {/* Desktop Fixed Right Telemetry Rail */}
        <aside
          ref={hudPanelRef}
          aria-label="Live bathysphere telemetry"
          data-testid="telemetry-hud"
          className="fixed right-4 lg:right-7 top-1/2 -translate-y-1/2 z-20 hidden md:block w-52 lg:w-56 rounded-xl border border-white/10 bg-slate-950/78 p-4 transition-colors duration-300"
        >
          <div className="pb-3 mb-3 border-b border-white/10">
            <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-cyan-300/85">
              Bathysphere Telemetry
            </p>
            <p className="mt-1 text-xs font-medium text-slate-200 truncate">
              {zoneName}
            </p>
          </div>

          <dl className="space-y-3">
            <div>
              <dt className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400">
                Depth
              </dt>
              <dd
                data-testid="telemetry-depth"
                className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular text-xl font-semibold text-white"
              >
                <span ref={depthRef}>0</span>
                <span className="text-xs font-normal text-cyan-300/80">m</span>
              </dd>
            </div>

            <div className="pt-2.5 border-t border-white/10">
              <dt className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400">
                Hydrostatic Pressure
              </dt>
              <dd
                ref={pressureValueWrapRef}
                data-testid="telemetry-pressure"
                className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular text-xl font-semibold text-white transition-colors"
              >
                <span ref={pressureRef}>1.0</span>
                <span className="text-xs font-normal text-slate-400">ATM</span>
              </dd>

              {/* Hull Stress Bar & Extreme Pressure Warning (active >= 6,000m) */}
              <div
                ref={stressWrapRef}
                data-testid="pressure-stress-banner"
                style={{ display: 'none' }}
                className="mt-2 pt-2 border-t border-white/10"
              >
                <span
                  ref={stressLabelRef}
                  className="block font-mono-tabular text-[10px] font-semibold tracking-wider text-amber-300"
                >
                  ▲ HULL STRESS: 0%
                </span>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    ref={stressBarRef}
                    className="h-full rounded-full bg-amber-400 transition-all duration-150"
                    style={{ width: '0%' }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-2.5 border-t border-white/10">
              <dt className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400">
                Water Temp
              </dt>
              <dd
                data-testid="telemetry-temp"
                className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular text-xl font-semibold text-white"
              >
                <span ref={tempRef}>26.0</span>
                <span className="text-xs font-normal text-slate-400">°C</span>
              </dd>
            </div>

            <div className="pt-2.5 border-t border-white/10">
              <dt className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400">
                Sunlight
              </dt>
              <dd
                data-testid="telemetry-sunlight"
                className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular text-xl font-semibold text-white"
              >
                <span ref={sunlightRef}>100</span>
                <span className="text-xs font-normal text-slate-400">%</span>
              </dd>
            </div>

            {/* 12-Specimen Catalog Counter */}
            <div className="pt-2.5 border-t border-white/10">
              <dt className="font-mono text-[10px] tracking-[0.14em] uppercase text-cyan-300/85">
                Specimens Logged
              </dt>
              <dd
                data-testid="specimens-logged-count"
                className="mt-1 flex items-baseline justify-between font-mono-tabular text-base font-semibold text-white"
              >
                <span>
                  {loggedCount} / {TOTAL_SPECIMENS}
                </span>
                <span className="text-[11px] font-normal text-cyan-200/80">{loggedPct}%</span>
              </dd>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-cyan-400 transition-all duration-300"
                  style={{ width: `${Math.max(loggedCount > 0 ? 8 : 0, loggedPct)}%` }}
                />
              </div>
            </div>
          </dl>
        </aside>

        {/* Mobile Compact Bottom Strip (slim bar) */}
        <aside
          aria-label="Mobile bathysphere telemetry"
          className="fixed bottom-0 inset-x-0 z-20 flex md:hidden items-center justify-between border-t border-white/10 bg-slate-950/92 px-3 py-2"
        >
          <div>
            <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-400">
              Depth
            </span>
            <span ref={mDepthRef} className="font-mono-tabular text-xs font-semibold text-cyan-200">
              0 m
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-slate-400">
              <span>Pressure</span>
              <span ref={mWarnRef} style={{ display: 'none' }} className="font-semibold">
                ▲ WARN
              </span>
            </span>
            <span ref={mPressureRef} className="font-mono-tabular text-xs font-semibold text-white">
              1.0 ATM
            </span>
          </div>
          <div>
            <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-400">
              Temp
            </span>
            <span ref={mTempRef} className="font-mono-tabular text-xs font-semibold text-white">
              26.0 °C
            </span>
          </div>
          <div>
            <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-400">
              Sun
            </span>
            <span ref={mSunlightRef} className="font-mono-tabular text-xs font-semibold text-white">
              100 %
            </span>
          </div>
          <div>
            <span className="block font-mono text-[9px] uppercase tracking-wider text-cyan-300/80">
              Logged
            </span>
            <span
              data-testid="mobile-specimens-logged"
              className="font-mono-tabular text-xs font-semibold text-cyan-200"
            >
              {loggedCount}/{TOTAL_SPECIMENS}
            </span>
          </div>
        </aside>
      </>
    );
  }
);
