import React, { useEffect, useRef } from 'react';

interface LineChartProps {
  data: number[];
  color: string;
  height?: number;
  min?: number;
  max?: number;
  fill?: boolean;
}

export const SparklineCanvas: React.FC<LineChartProps> = ({
  data,
  color,
  height = 68,
  min = -2.5,
  max = 2.5,
  fill = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Center reference line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (data.length < 2) return;

    const range = Math.max(0.001, max - min);
    ctx.beginPath();
    data.forEach((val, idx) => {
      const x = (idx / (data.length - 1)) * w;
      const norm = (val - min) / range;
      const y = h - Math.min(1, Math.max(0, norm)) * (h - 8) - 4;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (fill) {
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = `${color}22`;
      ctx.fill();
    }
  }, [data, color, min, max, fill]);

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={height}
      style={{ width: '100%', height: `${height}px`, display: 'block' }}
    />
  );
};
