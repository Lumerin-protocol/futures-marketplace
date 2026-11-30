import { styled } from "next-yak";
import {
  BaselineSeries,
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import { toUsdc } from "../../lib/portfolio/format";
import type { PnlPoint } from "../../lib/portfolio/model";
import { alpha } from "../../styles/color-utils";
import { tokens } from "../../styles/tokens";

interface CumulativePnlChartProps {
  series: readonly PnlPoint[];
}

/**
 * Cumulative realized PnL as a baseline at zero: gains above in the profit colour,
 * losses below in the loss colour. Themed like the hashprice chart, with zoom and
 * pan off because the period selector owns the range.
 */
export const CumulativePnlChart = ({ series }: CumulativePnlChartProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Baseline"> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      autoSize: true,
      handleScale: false,
      handleScroll: false,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: tokens.text.secondary,
        fontFamily: "inherit",
        // Satisfies the Apache-2.0 attribution link requirement of the library.
        attributionLogo: true,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: tokens.chart.grid },
      },
      rightPriceScale: { borderColor: tokens.chart.grid },
      // With zoom and scroll off, a resize must keep the whole period in view.
      timeScale: { borderColor: tokens.chart.grid, timeVisible: false, lockVisibleTimeRangeOnResize: true },
      crosshair: {
        mode: CrosshairMode.Magnet,
        vertLine: { color: tokens.chart.axisMuted, labelBackgroundColor: tokens.chart.tooltipBg },
        horzLine: { color: tokens.chart.axisMuted, labelBackgroundColor: tokens.chart.tooltipBg },
      },
    });

    const baseline = chart.addSeries(BaselineSeries, {
      baseValue: { type: "price", price: 0 },
      topLineColor: tokens.trading.profit,
      topFillColor1: alpha(tokens.trading.profit, 0.28),
      topFillColor2: alpha(tokens.trading.profit, 0.02),
      bottomLineColor: tokens.trading.loss,
      bottomFillColor1: alpha(tokens.trading.loss, 0.02),
      bottomFillColor2: alpha(tokens.trading.loss, 0.28),
      lineWidth: 2,
      priceLineVisible: false,
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });

    chartRef.current = chart;
    seriesRef.current = baseline;
    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    seriesRef.current?.setData(
      series.map((point) => ({ time: point.time as UTCTimestamp, value: toUsdc(point.value) })),
    );
    chartRef.current?.timeScale().fitContent();
  }, [series]);

  return <ChartBox ref={containerRef} role="img" aria-label="Cumulative realized PnL over the period, in USDC" />;
};

const ChartBox = styled.div`
  position: relative;
  width: 100%;
  height: 240px;
`;
