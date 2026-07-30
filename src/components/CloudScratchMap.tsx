"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent, TransitionEvent } from "react";

const BASE_MAP_SRC = "/images/map/PETA%20INDONESIA%20PART%202.png";
const CLOUD_MAP_SRC = "/images/map/PETA%20INDONESIA%20TERTUTUP%20AWAN.png";
const OPENING_AUDIO_SRC = "/audio/suara_opening.webm";
const WAVE_AUDIO_SRC = "/audio/ombak.webm";
const BOAT_IMAGE_SRC = "/images/boat/perahu_tanpa_bg.webp";
const NAINA_VIDEO_SRC = "/images/naina/more_happy.webm";
const NAINA_POSTER_SRC = "/images/naina/more_happy.png";
const SERAM_IMAGE_SRC = "/images/map/pulau_seram_without_bg.png";
const REVEAL_THRESHOLD = 40;
const OPENING_VOLUME = 1;
const WAVE_VOLUME = OPENING_VOLUME * 0.3;
const BOAT_APPEAR_DELAY_MS = 2500;
const BOAT_POSITION_CLASS = "left-[calc(80%-5cm)] top-[70%]";
const BOAT_SIZE_CLASS = "w-[6cm] max-w-[22vw]";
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
  const openingAudioRef = useRef<HTMLAudioElement | null>(null);
  const waveAudioRef = useRef<HTMLAudioElement | null>(null);
  const boatAppearTimeoutRef = useRef<number | null>(null);
  const hasStartedAudioRef = useRef(false);
  const scratchedCellsRef = useRef<Set<number>>(new Set());
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const [progress, setProgress] = useState(0);
  const [isCleared, setIsCleared] = useState(false);
  const [isBoatVisible, setIsBoatVisible] = useState(false);
  const [isSeramVisible, setIsSeramVisible] = useState(false);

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
    const openingAudio = openingAudioRef.current;
    const waveAudio = waveAudioRef.current;

    if (!openingAudio || !waveAudio || hasStartedAudioRef.current) {
      return;
    }

    hasStartedAudioRef.current = true;
    openingAudio.currentTime = 0;
    waveAudio.currentTime = 0;

    void Promise.all([openingAudio.play(), waveAudio.play()]).catch(() => {
      hasStartedAudioRef.current = false;
    });
  }, []);

  useEffect(() => {
    openingAudioRef.current = new Audio(OPENING_AUDIO_SRC);
    openingAudioRef.current.preload = "auto";
    openingAudioRef.current.loop = true;
    openingAudioRef.current.volume = OPENING_VOLUME;

    waveAudioRef.current = new Audio(WAVE_AUDIO_SRC);
    waveAudioRef.current.preload = "auto";
    waveAudioRef.current.loop = true;
    waveAudioRef.current.volume = WAVE_VOLUME;

    playOpeningAudio();

    return () => {
      openingAudioRef.current?.pause();
      waveAudioRef.current?.pause();
    };
  }, [playOpeningAudio]);

  useEffect(() => {
    if (!isCleared) {
      return;
    }

    boatAppearTimeoutRef.current = window.setTimeout(() => {
      setIsBoatVisible(true);
    }, BOAT_APPEAR_DELAY_MS);

    return () => {
      if (boatAppearTimeoutRef.current) {
        window.clearTimeout(boatAppearTimeoutRef.current);
      }
    };
  }, [isCleared]);

  const hideBoat = () => {
    setIsBoatVisible(false);
    setIsSeramVisible(false);
  };

  const handleBoatTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.propertyName === "transform" && isBoatVisible) {
      setIsSeramVisible(true);
    }
  };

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
    <main className="relative h-dvh w-screen overflow-hidden bg-[#053a4f] text-white" onClick={hideBoat}>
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
        <Image
          src={SERAM_IMAGE_SRC}
          alt=""
          fill
          priority
          sizes="100vw"
          className={`seram-highlight absolute inset-0 z-[5] h-full w-full object-cover ${
            isSeramVisible ? "seram-highlight-visible" : ""
          }`}
          aria-hidden={!isSeramVisible}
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

      {/* Letak perahu diatur lewat BOAT_POSITION_CLASS, ukuran perahu lewat BOAT_SIZE_CLASS. */}
      <div
        className={`boat-scene pointer-events-none absolute ${BOAT_POSITION_CLASS} ${BOAT_SIZE_CLASS} z-10 origin-center -translate-x-1/2 -translate-y-1/2 ${isBoatVisible ? "boat-scene-visible" : "boat-scene-hidden"
          }`}
        aria-hidden={!isBoatVisible}
        onTransitionEnd={handleBoatTransitionEnd}
      >
        <div className="boat-wave-motion relative w-full">
          {/* Posisi dan ukuran Naina diatur lewat className video ini: left/top untuk posisi, w untuk ukuran. */}
          <video
            src={NAINA_VIDEO_SRC}
            poster={NAINA_POSTER_SRC}
            className="absolute left-[25%] top-[calc(-10%)] z-40 h-auto w-[70%]"
            autoPlay
            muted
            loop
            playsInline
          />
          <Image
            src={BOAT_IMAGE_SRC}
            alt="Perahu Maluku"
            width={600}
            height={338}
            className="relative z-10 h-auto w-full"
            draggable={false}
          />
        </div>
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
