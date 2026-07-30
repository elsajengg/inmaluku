"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";

const BASE_MAP_SRC = "/images/map/PETA%20INDONESIA%20PART%202.png";
const CLOUD_MAP_SRC = "/images/map/PETA%20INDONESIA%20TERTUTUP%20AWAN.png";
const OPENING_AUDIO_SRC = "/audio/suara%20opening.mp3";
const REVEAL_THRESHOLD = 40;
const AUDIO_LIMIT_SECONDS = 80;
const GRID_COLUMNS = 20;
const GRID_ROWS = 12;

type Point = {
  x: number;
  y: number;
};

export default function CloudScratchMap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const cloudImageRef = useRef<HTMLImageElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioTimeoutRef = useRef<number | null>(null);
  const hasStartedAudioRef = useRef(false);
  const scratchedCellsRef = useRef<Set<number>>(new Set());
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const [progress, setProgress] = useState(0);
  const [isCleared, setIsCleared] = useState(false);

  const drawClouds = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    const image = cloudImageRef.current;

    if (!canvas || !wrapper || !image) {
      return;
    }

    const rect = wrapper.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const context = canvas.getContext("2d");

    if (!context) {
      return;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, rect.width, rect.height);

    const imageRatio = image.naturalWidth / image.naturalHeight;
    const canvasRatio = rect.width / rect.height;
    const drawWidth = canvasRatio > imageRatio ? rect.width : rect.height * imageRatio;
    const drawHeight = canvasRatio > imageRatio ? rect.width / imageRatio : rect.height;
    const offsetX = (rect.width - drawWidth) / 2;
    const offsetY = (rect.height - drawHeight) / 2;

    context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
  }, []);

  useEffect(() => {
    const image = new window.Image();
    image.src = CLOUD_MAP_SRC;
    image.onload = () => {
      cloudImageRef.current = image;
      drawClouds();
    };
  }, [drawClouds]);

  useEffect(() => {
    window.addEventListener("resize", drawClouds);

    return () => {
      window.removeEventListener("resize", drawClouds);
    };
  }, [drawClouds]);

  const playOpeningAudio = useCallback(() => {
    const audio = audioRef.current;

    if (!audio || hasStartedAudioRef.current) {
      return;
    }

    hasStartedAudioRef.current = true;
    audio.currentTime = 0;

    void audio.play().catch(() => {
      hasStartedAudioRef.current = false;
    });

    audioTimeoutRef.current = window.setTimeout(() => {
      audio.pause();
      audio.currentTime = 0;
    }, AUDIO_LIMIT_SECONDS * 1000);
  }, []);

  useEffect(() => {
    audioRef.current = new Audio(OPENING_AUDIO_SRC);
    audioRef.current.preload = "auto";
    playOpeningAudio();

    return () => {
      if (audioTimeoutRef.current) {
        window.clearTimeout(audioTimeoutRef.current);
      }

      audioRef.current?.pause();
    };
  }, [playOpeningAudio]);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return null;
    }

    const rect = canvas.getBoundingClientRect();

    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const markProgress = (point: Point) => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const column = Math.min(GRID_COLUMNS - 1, Math.max(0, Math.floor((point.x / rect.width) * GRID_COLUMNS)));
    const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((point.y / rect.height) * GRID_ROWS)));
    const cell = row * GRID_COLUMNS + column;

    scratchedCellsRef.current.add(cell);

    const nextProgress = Math.min(
      100,
      Math.round((scratchedCellsRef.current.size / (GRID_COLUMNS * GRID_ROWS)) * 100),
    );

    setProgress(nextProgress);

    if (nextProgress >= REVEAL_THRESHOLD) {
      setIsCleared(true);
    }
  };

  const eraseAt = (point: Point, previousPoint: Point | null) => {
    if (isCleared) {
      return;
    }

    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");

    if (!canvas || !context) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const radius = Math.max(52, Math.min(rect.width, rect.height) * 0.078);

    context.globalCompositeOperation = "destination-out";
    context.globalAlpha = 0.38;

    const distance = previousPoint ? Math.hypot(point.x - previousPoint.x, point.y - previousPoint.y) : 0;
    const steps = Math.max(1, Math.ceil(distance / (radius * 0.18)));

    for (let index = 0; index <= steps; index += 1) {
      const ratio = steps === 0 ? 1 : index / steps;
      const brushPoint = previousPoint
        ? {
            x: previousPoint.x + (point.x - previousPoint.x) * ratio,
            y: previousPoint.y + (point.y - previousPoint.y) * ratio,
          }
        : point;
      const gradient = context.createRadialGradient(
        brushPoint.x,
        brushPoint.y,
        radius * 0.12,
        brushPoint.x,
        brushPoint.y,
        radius,
      );

      gradient.addColorStop(0, "rgba(0,0,0,0.5)");
      gradient.addColorStop(0.34, "rgba(0,0,0,0.28)");
      gradient.addColorStop(0.68, "rgba(0,0,0,0.1)");
      gradient.addColorStop(0.9, "rgba(0,0,0,0.035)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");

      context.fillStyle = gradient;
      context.beginPath();
      context.arc(brushPoint.x, brushPoint.y, radius, 0, Math.PI * 2);
      context.fill();
    }

    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    markProgress(point);
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const point = getPoint(event);

    if (!point) {
      return;
    }

    playOpeningAudio();
    event.currentTarget.setPointerCapture(event.pointerId);
    isDrawingRef.current = true;
    lastPointRef.current = point;
    eraseAt(point, null);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) {
      return;
    }

    const point = getPoint(event);

    if (!point) {
      return;
    }

    eraseAt(point, lastPointRef.current);
    lastPointRef.current = point;
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#053a4f] text-white">
      <div ref={wrapperRef} className="absolute inset-0">
        <Image
          src={BASE_MAP_SRC}
          alt="Peta Indonesia"
          fill
          priority
          sizes="100vw"
          className="h-full w-full object-cover"
          draggable={false}
        />
        <canvas
          ref={canvasRef}
          aria-label="Geser layar untuk membuka peta Indonesia"
          className={`absolute inset-0 h-full w-full touch-none transition-opacity duration-700 ${isCleared ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
          onPointerLeave={stopDrawing}
        />
      </div>

      <div className="pointer-events-none absolute bottom-6 left-1/2 w-[min(420px,calc(100vw-32px))] -translate-x-1/2">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/30 shadow-[0_0_24px_rgba(255,255,255,0.24)] backdrop-blur">
          <div
            className="h-full rounded-full bg-white transition-all duration-200"
            style={{ width: `${isCleared ? 100 : progress}%` }}
          />
        </div>
      </div>
    </main>
  );
}
