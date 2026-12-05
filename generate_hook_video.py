#!/usr/bin/env python3
"""
CareBridge Motion Graphics Video Generator
Renders a 22-second cinematic 1080p motion graphics hook video with synchronized Web Audio.
Outputs:
- public/carebridge-hook.mp4
- public/carebridge-hook.webm
- public/carebridge-hook-poster.png
- Also mirrored into dist/ for immediate production availability.
"""

import os
import sys
import json
import base64
import shutil
from playwright.sync_api import sync_playwright

WORKSPACE = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(WORKSPACE, 'public')
DIST_DIR = os.path.join(WORKSPACE, 'dist')
os.makedirs(PUBLIC_DIR, exist_ok=True)
os.makedirs(DIST_DIR, exist_ok=True)

HTML_CONTENT = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>CareBridge Motion Graphics Renderer</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Outfit:wght@600;700;800;900&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #060913;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      font-family: 'Plus Jakarta Sans', sans-serif;
    }
    #canvas {
      width: 1920px;
      height: 1080px;
      background: #060913;
      display: block;
    }
  </style>
</head>
<body>
  <canvas id="canvas" width="1920" height="1080"></canvas>

  <script>
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const W = 1920;
    const H = 1080;

    const TOTAL_DURATION_SEC = 22.0;
    const FPS = 60;
    const TOTAL_FRAMES = Math.round(TOTAL_DURATION_SEC * FPS);

    // Particles system
    const particles = [];
    for (let i = 0; i < 90; i++) {
      particles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.3 - Math.random() * 0.7,
        size: 1.5 + Math.random() * 2.5,
        alpha: 0.15 + Math.random() * 0.45,
        color: Math.random() > 0.4 ? '#06b6d4' : '#e11d48'
      });
    }

    // Audio Engine
    let audioCtx = null;
    let audioDest = null;

    function initAudio() {
      if (audioCtx) return;
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioDest = audioCtx.createMediaStreamDestination();
    }

    function playCinematicBoom(time, freq = 90, dur = 1.0) {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(28, time + dur);
      gain.gain.setValueAtTime(0.65, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(audioDest);
      osc.start(time);
      osc.stop(time + dur);
    }

    function playBeep(time, freq = 1200, dur = 0.08) {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.25, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(audioDest);
      osc.start(time);
      osc.stop(time + dur);
    }

    function playHeartbeat(time) {
      if (!audioCtx) return;
      // thump 1
      const o1 = audioCtx.createOscillator();
      const g1 = audioCtx.createGain();
      o1.type = 'sine';
      o1.frequency.setValueAtTime(75, time);
      o1.frequency.exponentialRampToValueAtTime(35, time + 0.1);
      g1.gain.setValueAtTime(0.5, time);
      g1.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
      o1.connect(g1);
      g1.connect(audioDest);
      o1.start(time);
      o1.stop(time + 0.1);

      // thump 2
      const o2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(85, time + 0.14);
      o2.frequency.exponentialRampToValueAtTime(35, time + 0.25);
      g2.gain.setValueAtTime(0.6, time + 0.14);
      g2.gain.exponentialRampToValueAtTime(0.01, time + 0.25);
      o2.connect(g2);
      g2.connect(audioDest);
      o2.start(time + 0.14);
      o2.stop(time + 0.25);
    }

    function playChords(time) {
      if (!audioCtx) return;
      const freqs = [130.81, 164.81, 196.00, 261.63, 392.00]; // C major 7th open
      freqs.forEach((f, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, time);
        gain.gain.setValueAtTime(0.12 / freqs.length, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 3.8);
        osc.connect(gain);
        gain.connect(audioDest);
        osc.start(time + idx * 0.05);
        osc.stop(time + 4.0);
      });
    }

    // Schedule audio cues across the 22 seconds
    function scheduleAudioTrack() {
      if (!audioCtx) return;
      const now = audioCtx.currentTime + 0.05;
      
      // Scene 1: 0s - 4.4s (Emergency alert & heartbeats)
      playCinematicBoom(now, 100, 1.2);
      playHeartbeat(now + 0.4);
      playBeep(now + 0.4, 1500, 0.06);
      playHeartbeat(now + 1.4);
      playBeep(now + 1.4, 1500, 0.06);
      playHeartbeat(now + 2.4);
      playBeep(now + 2.4, 1650, 0.06);
      playHeartbeat(now + 3.3);
      playBeep(now + 3.3, 1800, 0.07);

      // Scene 2: 4.4s - 8.8s (Zero-Login SOS & Ambulance Telemetry)
      const s2 = now + 4.4;
      playCinematicBoom(s2, 85, 1.1);
      playBeep(s2 + 0.3, 980, 0.1);
      playBeep(s2 + 0.5, 1320, 0.1);
      playBeep(s2 + 1.8, 1100, 0.05);
      playBeep(s2 + 2.8, 1400, 0.05);

      // Scene 3: 8.8s - 13.2s (3D Cyber Radar & AI Bed Match)
      const s3 = now + 8.8;
      playCinematicBoom(s3, 95, 1.1);
      playBeep(s3 + 0.4, 750, 0.2); // radar ping
      playBeep(s3 + 1.6, 880, 0.2);
      playBeep(s3 + 2.8, 1050, 0.2);
      playBeep(s3 + 3.2, 1760, 0.12); // Lock confirmed

      // Scene 4: 13.2s - 17.6s (Unified Regional Matrix)
      const s4 = now + 13.2;
      playCinematicBoom(s4, 90, 1.0);
      playBeep(s4 + 0.5, 1200, 0.06);
      playBeep(s4 + 0.8, 1400, 0.06);
      playBeep(s4 + 1.1, 1600, 0.06);
      playBeep(s4 + 2.2, 1300, 0.08);

      // Scene 5: 17.6s - 22.0s (CareBridge Logo Climax)
      const s5 = now + 17.6;
      playCinematicBoom(s5, 75, 2.2);
      playChords(s5 + 0.1);
      playHeartbeat(s5 + 1.2);
      playHeartbeat(s5 + 2.6);
    }

    // Helper: Draw Glassmorphic Card
    function drawCard(x, y, w, h, radius, fillAlpha = 0.65, borderCol = 'rgba(255,255,255,0.12)') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fillStyle = `rgba(13, 21, 39, ${fillAlpha})`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = borderCol;
      ctx.stroke();
      ctx.restore();
    }

    // Helper: Draw Pulsing Dot
    function drawPulsingDot(x, y, color, radius, time) {
      ctx.save();
      const wave = Math.sin(time * 6) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(x, y, radius + wave * 6, 0, Math.PI * 2);
      ctx.fillStyle = color.replace(')', ', 0.25)').replace('rgb', 'rgba');
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.restore();
    }

    // Background Rendering
    function drawGlobalBackground(t) {
      // Vignette radial gradient
      const grad = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 1100);
      grad.addColorStop(0, '#0c152a');
      grad.addColorStop(0.7, '#070b16');
      grad.addColorStop(1, '#03050a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Cyber floor grid (perspective bottom)
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 48, 80, 0.28)';
      ctx.lineWidth = 1;
      const horizonY = 700;
      for (let i = 0; i <= 14; i++) {
        const y = horizonY + Math.pow(i / 14, 2.2) * 380;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      for (let x = -400; x <= W + 400; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x, horizonY);
        const spread = (x - W / 2) * 2.2;
        ctx.lineTo(W / 2 + spread, H);
        ctx.stroke();
      }
      ctx.restore();

      // Ambient floating particles
      ctx.save();
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < 0) p.y = H;
        if (p.x < 0) p.x = W;
        if (p.x > W) p.x = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
        ctx.fill();
      });
      ctx.restore();

      // Global HUD frame border & status bar
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.strokeRect(40, 40, W - 80, H - 80);

      // Corner tick marks
      const cSize = 24;
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      // top-left
      ctx.beginPath(); ctx.moveTo(40, 40 + cSize); ctx.lineTo(40, 40); ctx.lineTo(40 + cSize, 40); ctx.stroke();
      // top-right
      ctx.beginPath(); ctx.moveTo(W - 40 - cSize, 40); ctx.lineTo(W - 40, 40); ctx.lineTo(W - 40, 40 + cSize); ctx.stroke();
      // bottom-left
      ctx.beginPath(); ctx.moveTo(40, H - 40 - cSize); ctx.lineTo(40, H - 40); ctx.lineTo(40 + cSize, H - 40); ctx.stroke();
      // bottom-right
      ctx.beginPath(); ctx.moveTo(W - 40 - cSize, H - 40); ctx.lineTo(W - 40, H - 40); ctx.lineTo(W - 40, H - 40 - cSize); ctx.stroke();

      // Top Header HUD text
      ctx.font = '600 13px "JetBrains Mono"';
      ctx.fillStyle = '#64748b';
      ctx.fillText('CAREBRIDGE MISSION CONTROL // REGIONAL EMERGENCY TELEMETRY GRID', 65, 68);

      const isLiveBlink = Math.sin(t * 8) > 0;
      ctx.fillStyle = isLiveBlink ? '#10b981' : '#059669';
      ctx.beginPath(); ctx.arc(W - 145, 64, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SYSTEM LIVE', W - 130, 68);

      // Bottom Footer HUD
      ctx.fillStyle = '#475569';
      ctx.fillText('LOC: NCR HEALTHCARE CORRIDOR (28.6289° N, 77.3789° E) | SECURE TLS 1.3 | WEBSOCKET POOL: ONLINE', 65, H - 56);
      ctx.fillText('carebridge-5zro.onrender.com', W - 295, H - 56);
      ctx.restore();
    }

    // ==========================================
    // SCENE 1 (0.0s - 4.4s): CRITICAL EMERGENCY
    // ==========================================
    function drawScene1(t) {
      const localT = t; // 0 to 4.4
      const fadeIn = Math.min(1, localT / 0.5);
      const fadeOut = localT > 3.9 ? Math.max(0, (4.4 - localT) / 0.5) : 1;
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Emergency red pulse vignette
      const redPulse = (Math.sin(localT * 8) * 0.5 + 0.5) * 0.25;
      const redGrad = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1000);
      redGrad.addColorStop(0, 'rgba(225, 29, 72, 0)');
      redGrad.addColorStop(1, `rgba(225, 29, 72, ${redPulse})`);
      ctx.fillStyle = redGrad;
      ctx.fillRect(0, 0, W, H);

      // Alert Banner
      drawCard(W / 2 - 280, 140, 560, 48, 24, 0.8, 'rgba(244, 63, 94, 0.4)');
      drawPulsingDot(W / 2 - 240, 164, 'rgb(244, 63, 94)', 5, localT);
      ctx.font = '700 14px "JetBrains Mono"';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('CRITICAL HEALTHCARE EMERGENCY DETECTED', W / 2 - 215, 169);

      // Main kinetic text
      ctx.textAlign = 'center';
      ctx.font = '900 78px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.4)';
      ctx.shadowBlur = 24;
      ctx.fillText('EVERY SECOND DECIDES A LIFE.', W / 2, 275);
      ctx.shadowBlur = 0;

      ctx.font = '600 24px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Standard ambulance dispatch and triage takes 18+ agonizing minutes.', W / 2, 325);

      // Live ECG Heart Monitor Waveform
      const ecgY = 560;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 18;
      ctx.beginPath();

      const waveSpeed = localT * 420;
      for (let x = 160; x <= W - 160; x += 3) {
        const sampleX = (x + waveSpeed) % 450;
        let dy = 0;
        // P-Q-R-S-T cardiac waveform pattern
        if (sampleX > 180 && sampleX < 205) dy = -Math.sin((sampleX - 180) / 25 * Math.PI) * 18; // P
        else if (sampleX >= 205 && sampleX < 220) dy = 15; // Q
        else if (sampleX >= 220 && sampleX < 240) dy = -140; // R peak!
        else if (sampleX >= 240 && sampleX < 260) dy = 45; // S
        else if (sampleX >= 280 && sampleX < 330) dy = -Math.sin((sampleX - 280) / 50 * Math.PI) * 32; // T
        
        if (x === 160) ctx.moveTo(x, ecgY + dy);
        else ctx.lineTo(x, ecgY + dy);
      }
      ctx.stroke();
      ctx.restore();

      // Lower Telemetry Stat Cards
      const cardY = 720;
      const cardW = 360;
      const cardH = 160;
      const spacing = 40;
      const startX = (W - (cardW * 3 + spacing * 2)) / 2;

      // Card 1: Citizen Distress
      drawCard(startX, cardY, cardW, cardH, 16, 0.7, 'rgba(244, 63, 94, 0.3)');
      ctx.textAlign = 'left';
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('DISTRESS INTAKE', startX + 24, cardY + 36);
      ctx.font = '800 36px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('164 BPM', startX + 24, cardY + 82);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Critical Ventricular Tachycardia', startX + 24, cardY + 115);

      // Card 2: GPS Coordinates
      drawCard(startX + cardW + spacing, cardY, cardW, cardH, 16, 0.7, 'rgba(6, 182, 212, 0.3)');
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('CALLER GEO-PIN', startX + cardW + spacing + 24, cardY + 36);
      ctx.font = '800 32px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('28.6289° N', startX + cardW + spacing + 24, cardY + 80);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Sector 62, Noida Urban Grid', startX + cardW + spacing + 24, cardY + 115);

      // Card 3: Status
      drawCard(startX + (cardW + spacing) * 2, cardY, cardW, cardH, 16, 0.7, 'rgba(245, 158, 11, 0.3)');
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('REGIONAL QUEUE', startX + (cardW + spacing) * 2 + 24, cardY + 36);
      ctx.font = '800 36px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('CODE RED', startX + (cardW + spacing) * 2 + 24, cardY + 82);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Immediate Priority Dispatch Required', startX + (cardW + spacing) * 2 + 24, cardY + 115);

      ctx.restore();
    }

    // ==========================================
    // SCENE 2 (4.4s - 8.8s): ZERO-LOGIN PUBLIC SOS
    // ==========================================
    function drawScene2(t) {
      const localT = t - 4.4;
      const fadeIn = Math.min(1, localT / 0.5);
      const fadeOut = localT > 3.9 ? Math.max(0, (4.4 - localT) / 0.5) : 1;
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Section Tag
      drawCard(140, 130, 260, 38, 19, 0.8, 'rgba(6, 182, 212, 0.4)');
      ctx.textAlign = 'left';
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('BREAKTHROUGH 01 // INSTANT SOS', 158, 154);

      // Main kinetic text
      ctx.font = '900 68px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(6, 182, 212, 0.35)';
      ctx.shadowBlur = 20;
      ctx.fillText('ZERO LOGIN. ZERO DELAY.', 140, 235);
      ctx.shadowBlur = 0;

      ctx.font = '600 22px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('In critical life-and-death seconds, citizens cannot register or remember passwords.', 140, 280);
      ctx.fillText('1-tap public SOS captures browser GPS and deploys regional emergency units instantly.', 140, 312);

      // Left: 3D Smartphone Device Graphic
      const phoneX = 220;
      const phoneY = 370;
      const phoneW = 320;
      const phoneH = 560;

      drawCard(phoneX, phoneY, phoneW, phoneH, 36, 0.9, 'rgba(255, 255, 255, 0.2)');
      // Phone Screen Top Notch & Speaker
      ctx.beginPath();
      ctx.arc(phoneX + phoneW / 2, phoneY + 24, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();

      // Phone Inside Content
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.textAlign = 'center';
      ctx.fillText('CAREBRIDGE CITIZEN SOS', phoneX + phoneW / 2, phoneY + 70);

      // Giant Red Pulsing SOS Button
      const btnX = phoneX + phoneW / 2;
      const btnY = phoneY + 230;
      const btnR = 75;
      const pulseWave = Math.sin(localT * 6) * 12;

      // Outer ripple
      ctx.beginPath();
      ctx.arc(btnX, btnY, btnR + 25 + pulseWave, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(225, 29, 72, 0.18)';
      ctx.fill();

      // Main Button
      const btnGrad = ctx.createLinearGradient(btnX, btnY - btnR, btnX, btnY + btnR);
      btnGrad.addColorStop(0, '#f43f5e');
      btnGrad.addColorStop(1, '#be123c');
      ctx.beginPath();
      ctx.arc(btnX, btnY, btnR, 0, Math.PI * 2);
      ctx.fillStyle = btnGrad;
      ctx.shadowColor = '#e11d48';
      ctx.shadowBlur = 25;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 24px "Outfit"';
      ctx.fillText('SOS', btnX, btnY - 5);
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillText('DISPATCH NOW', btnX, btnY + 20);

      // Status badge inside phone
      drawCard(phoneX + 24, phoneY + 360, phoneW - 48, 85, 16, 0.7, 'rgba(16, 185, 129, 0.3)');
      drawPulsingDot(phoneX + 50, phoneY + 395, 'rgb(16, 185, 129)', 4, localT);
      ctx.textAlign = 'left';
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('HIGH-ACCURACY GPS PIN', phoneX + 68, phoneY + 392);
      ctx.font = '500 13px "Plus Jakarta Sans"';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('28.6289° N, 77.3789° E (±4m)', phoneX + 68, phoneY + 414);

      // Right: High-tech Ambulance Telemetry & Route Map
      const mapX = 640;
      const mapY = 370;
      const mapW = 1140;
      const mapH = 560;

      drawCard(mapX, mapY, mapW, mapH, 24, 0.75, 'rgba(6, 182, 212, 0.25)');

      // Street Grid lines inside card
      ctx.save();
      ctx.beginPath();
      ctx.rect(mapX, mapY, mapW, mapH);
      ctx.clip();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
      ctx.lineWidth = 1.5;
      for (let x = mapX; x <= mapX + mapW; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, mapY); ctx.lineTo(x, mapY + mapH); ctx.stroke();
      }
      for (let y = mapY; y <= mapY + mapH; y += 80) {
        ctx.beginPath(); ctx.moveTo(mapX, y); ctx.lineTo(mapX + mapW, y); ctx.stroke();
      }

      // Ambulance Highway Path (Glowing Cyan Route)
      const p1 = { x: mapX + 120, y: mapY + 420 };
      const p2 = { x: mapX + 440, y: mapY + 260 };
      const p3 = { x: mapX + 780, y: mapY + 320 };
      const p4 = { x: mapX + 980, y: mapY + 160 };

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.9)';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.lineTo(p4.x, p4.y);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Caller Location Beacon
      drawPulsingDot(p1.x, p1.y, 'rgb(244, 63, 94)', 8, localT);
      ctx.font = '700 13px "JetBrains Mono"';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('CALLER LOCATION (CITIZEN)', p1.x - 30, p1.y + 30);

      // Hospital Target Node
      drawPulsingDot(p4.x, p4.y, 'rgb(16, 185, 129)', 8, localT);
      ctx.fillStyle = '#10b981';
      ctx.fillText('APEX TRAUMA CENTER (ICU LOCK)', p4.x - 120, p4.y - 20);

      // Moving Ambulance along route
      const progress = (localT * 0.28) % 1;
      let ambX, ambY;
      if (progress < 0.35) {
        const seg = progress / 0.35;
        ambX = p1.x + (p2.x - p1.x) * seg;
        ambY = p1.y + (p2.y - p1.y) * seg;
      } else if (progress < 0.7) {
        const seg = (progress - 0.35) / 0.35;
        ambX = p2.x + (p3.x - p2.x) * seg;
        ambY = p2.y + (p3.y - p2.y) * seg;
      } else {
        const seg = (progress - 0.7) / 0.3;
        ambX = p3.x + (p4.x - p3.x) * seg;
        ambY = p3.y + (p4.y - p3.y) * seg;
      }

      // Draw Ambulance Unit Badge
      drawCard(ambX - 85, ambY - 65, 170, 48, 12, 0.9, 'rgba(6, 182, 212, 0.8)');
      ctx.font = '800 13px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('🚑 ALS UNIT-07', ambX - 70, ambY - 42);
      ctx.font = '600 11px "Plus Jakarta Sans"';
      ctx.fillStyle = '#e2e8f0';
      const etaMin = Math.max(1, 4 - Math.floor(localT * 0.7));
      const etaSec = Math.floor((4.4 - localT) * 14) % 60;
      ctx.fillText(`ETA: 0${etaMin}:${etaSec < 10 ? '0' : ''}${etaSec} MIN`, ambX - 70, ambY - 25);

      drawPulsingDot(ambX, ambY, 'rgb(6, 182, 212)', 7, localT);
      ctx.restore();

      ctx.restore();
    }

    // ==========================================
    // SCENE 3 (8.8s - 13.2s): AI BED & RADAR
    // ==========================================
    function drawScene3(t) {
      const localT = t - 8.8;
      const fadeIn = Math.min(1, localT / 0.5);
      const fadeOut = localT > 3.9 ? Math.max(0, (4.4 - localT) / 0.5) : 1;
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Section Tag
      drawCard(140, 130, 310, 38, 19, 0.8, 'rgba(16, 185, 129, 0.4)');
      ctx.textAlign = 'left';
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('BREAKTHROUGH 02 // ALGORITHMIC TRIAGE', 158, 154);

      // Headline
      ctx.font = '900 68px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(16, 185, 129, 0.35)';
      ctx.shadowBlur = 20;
      ctx.fillText('REAL-TIME ICU & BED READINESS.', 140, 235);
      ctx.shadowBlur = 0;

      ctx.font = '600 22px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Dynamic algorithmic matching scores regional facilities by clinical specialty,', 140, 280);
      ctx.fillText('resuscitation bed readiness, and transit distance to lock admission before arrival.', 140, 312);

      // Left: 3D Cyber Radar Screen
      const radarX = 460;
      const radarY = 660;
      const radarR = 260;

      // Radar Concentric Circles
      ctx.save();
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.3)';
      ctx.lineWidth = 1.5;
      [0.3, 0.6, 0.9, 1.0].forEach(factor => {
        ctx.beginPath();
        ctx.arc(radarX, radarY, radarR * factor, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Crosshairs
      ctx.beginPath();
      ctx.moveTo(radarX - radarR, radarY); ctx.lineTo(radarX + radarR, radarY);
      ctx.moveTo(radarX, radarY - radarR); ctx.lineTo(radarX, radarY + radarR);
      ctx.stroke();

      // Rotating Radar Sweep Beam
      const sweepAngle = (localT * 2.4) % (Math.PI * 2);
      const sweepGrad = ctx.createConicGradient(sweepAngle, radarX, radarY);
      sweepGrad.addColorStop(0, 'rgba(6, 182, 212, 0.4)');
      sweepGrad.addColorStop(0.12, 'rgba(6, 182, 212, 0.0)');
      sweepGrad.addColorStop(1, 'rgba(6, 182, 212, 0.0)');
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.arc(radarX, radarY, radarR, 0, Math.PI * 2);
      ctx.fill();

      // Radar Center Caller
      drawPulsingDot(radarX, radarY, 'rgb(244, 63, 94)', 6, localT);

      // Hospital Nodes on Radar
      const hospitals = [
        { name: 'Apex Trauma Center', beds: '24 Beds', match: '99.4%', opt: true, angle: 0.6, dist: 160 },
        { name: 'Aurelia Medical Institute', beds: '11 Beds', match: '88.1%', opt: false, angle: 2.2, dist: 210 },
        { name: 'St. Raphael Hospital', beds: '18 Beds', match: '82.6%', opt: false, angle: 3.8, dist: 190 },
        { name: 'Crescent Multispeciality', beds: '7 Beds', match: '74.2%', opt: false, angle: 5.1, dist: 140 },
      ];

      hospitals.forEach(h => {
        const hx = radarX + Math.cos(h.angle) * h.dist;
        const hy = radarY + Math.sin(h.angle) * h.dist;

        if (h.opt) {
          // Vector connection line
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.8)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(radarX, radarY);
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.setLineDash([]);
          drawPulsingDot(hx, hy, 'rgb(16, 185, 129)', 8, localT);
        } else {
          drawPulsingDot(hx, hy, 'rgb(6, 182, 212)', 5, localT);
        }
      });
      ctx.restore();

      // Right: Algorithmic Match Cards
      const cardStartX = 860;
      const cardY = 370;
      const cW = 920;

      // Selected Hospital Feature Box (Apex Trauma)
      drawCard(cardStartX, cardY, cW, 250, 20, 0.85, 'rgba(16, 185, 129, 0.5)');
      drawPulsingDot(cardStartX + 36, cardY + 45, 'rgb(16, 185, 129)', 6, localT);
      ctx.font = '800 13px "JetBrains Mono"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('OPTIMAL MATCH (SCORE: 99.4%) // AUTO-ALLOCATED', cardStartX + 56, cardY + 50);

      ctx.font = '800 36px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Apex Trauma Center — Greater Noida West', cardStartX + 36, cardY + 105);

      // Bed Metrics Badges
      const metricY = cardY + 135;
      drawCard(cardStartX + 36, metricY, 260, 80, 14, 0.6, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '600 12px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('AVAILABLE CAPACITY', cardStartX + 52, metricY + 30);
      ctx.font = '800 26px "Outfit"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('24 BEDS READY', cardStartX + 52, metricY + 62);

      drawCard(cardStartX + 316, metricY, 260, 80, 14, 0.6, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '600 12px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('SPECIALTY READINESS', cardStartX + 332, metricY + 30);
      ctx.font = '800 20px "Outfit"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('CARDIAC ICU LOCK', cardStartX + 332, metricY + 62);

      drawCard(cardStartX + 596, metricY, 280, 80, 14, 0.6, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '600 12px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('RESERVATION SPEED', cardStartX + 612, metricY + 30);
      ctx.font = '800 26px "Outfit"';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('0.8 SECONDS', cardStartX + 612, metricY + 62);

      // Other synchronized hospitals list
      const subCardY = cardY + 275;
      const subW = (cW - 30) / 2;
      drawCard(cardStartX, subCardY, subW, 110, 16, 0.6, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 16px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Aurelia Medical Institute', cardStartX + 24, subCardY + 40);
      ctx.font = '500 14px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Sector 62, Noida • 11 Beds Ready (88.1% Match)', cardStartX + 24, subCardY + 72);

      drawCard(cardStartX + subW + 30, subCardY, subW, 110, 16, 0.6, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 16px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('St. Raphael Hospital', cardStartX + subW + 54, subCardY + 40);
      ctx.font = '500 14px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Indirapuram, Ghaziabad • 18 Beds Ready (82.6% Match)', cardStartX + subW + 54, subCardY + 72);

      ctx.restore();
    }

    // ==========================================
    // SCENE 4 (13.2s - 17.6s): UNIFIED COMMAND
    // ==========================================
    function drawScene4(t) {
      const localT = t - 13.2;
      const fadeIn = Math.min(1, localT / 0.5);
      const fadeOut = localT > 3.9 ? Math.max(0, (4.4 - localT) / 0.5) : 1;
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Section Tag
      drawCard(W / 2 - 200, 110, 400, 38, 19, 0.8, 'rgba(245, 158, 11, 0.4)');
      ctx.textAlign = 'center';
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('BREAKTHROUGH 03 // MULTI-DESK GATEWAY', W / 2, 134);

      // Main kinetic text
      ctx.font = '900 68px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(245, 158, 11, 0.35)';
      ctx.shadowBlur = 20;
      ctx.fillText('ONE UNIFIED HEALTHCARE MATRIX.', W / 2, 215);
      ctx.shadowBlur = 0;

      ctx.font = '600 22px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Connecting hospital facility desks, paramedic emergency units, and command triage on one real-time grid.', W / 2, 260);

      // 4 Operational Desks 2x2 Matrix
      const gridW = 760;
      const gridH = 260;
      const gx1 = W / 2 - gridW - 25;
      const gx2 = W / 2 + 25;
      const gy1 = 330;
      const gy2 = 625;

      // Panel 1: Hospital Facility Desks
      drawCard(gx1, gy1, gridW, gridH, 20, 0.75, 'rgba(6, 182, 212, 0.35)');
      ctx.textAlign = 'left';
      drawPulsingDot(gx1 + 35, gy1 + 42, 'rgb(6, 182, 212)', 6, localT);
      ctx.font = '800 24px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('🏥 Hospital Facility Desks', gx1 + 55, gy1 + 48);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Tailored 1-click facility desks for Aurelia, Crescent, St. Raphael & Apex.', gx1 + 35, gy1 + 86);
      ctx.fillText('Hospital staff adjust ward and ICU capacity without regional noise overload.', gx1 + 35, gy1 + 114);
      // Metric badge
      drawCard(gx1 + 35, gy1 + 150, 320, 70, 12, 0.5, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('1-CLICK CAPACITY ADJUSTER', gx1 + 50, gy1 + 178);
      ctx.font = '800 20px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('INSTANT CAPACITY SYNC', gx1 + 50, gy1 + 204);

      // Panel 2: Mobile Paramedic EMT Units
      drawCard(gx2, gy1, gridW, gridH, 20, 0.75, 'rgba(225, 29, 72, 0.35)');
      drawPulsingDot(gx2 + 35, gy1 + 42, 'rgb(225, 29, 72)', 6, localT);
      ctx.font = '800 24px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('🚑 Mobile Paramedic EMT Units', gx2 + 55, gy1 + 48);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('On-scene emergency patient intake, vital signs telemetry and live transit ETA.', gx2 + 35, gy1 + 86);
      ctx.fillText('Pre-registers arriving patients directly into emergency room resuscitation queues.', gx2 + 35, gy1 + 114);
      drawCard(gx2 + 35, gy1 + 150, 320, 70, 12, 0.5, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('TRANSIT VITALS TELEMETRY', gx2 + 50, gy1 + 178);
      ctx.font = '800 20px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('REAL-TIME SPO2 & ECG', gx2 + 50, gy1 + 204);

      // Panel 3: Command & Regional Dispatch
      drawCard(gx1, gy2, gridW, gridH, 20, 0.75, 'rgba(16, 185, 129, 0.35)');
      drawPulsingDot(gx1 + 35, gy2 + 42, 'rgb(16, 185, 129)', 6, localT);
      ctx.font = '800 24px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('🛡️ Regional Triage Coordinators', gx1 + 55, gy2 + 48);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Central command oversight of all regional hospital transfers and ICU surges.', gx1 + 35, gy2 + 86);
      ctx.fillText('Authorizes emergency hospital-to-hospital handoffs in under 30 seconds.', gx1 + 35, gy2 + 114);
      drawCard(gx1 + 35, gy2 + 150, 320, 70, 12, 0.5, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('INTER-HOSPITAL TRANSFERS', gx1 + 50, gy2 + 178);
      ctx.font = '800 20px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('1-TAP REFERRAL APPROVAL', gx1 + 50, gy2 + 204);

      // Panel 4: Immutable Compliance & Audit
      drawCard(gx2, gy2, gridW, gridH, 20, 0.75, 'rgba(245, 158, 11, 0.35)');
      drawPulsingDot(gx2 + 35, gy2 + 42, 'rgb(245, 158, 11)', 6, localT);
      ctx.font = '800 24px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('📋 Tamper-Evident Audit Trail', gx2 + 55, gy2 + 48);
      ctx.font = '500 15px "Plus Jakarta Sans"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Cryptographic audit trail capturing every triage decision, timestamp & state snapshot.', gx2 + 35, gy2 + 86);
      ctx.fillText('Ensures full medical-legal accountability and emergency clinical compliance.', gx2 + 35, gy2 + 114);
      drawCard(gx2 + 35, gy2 + 150, 320, 70, 12, 0.5, 'rgba(255, 255, 255, 0.1)');
      ctx.font = '700 12px "JetBrains Mono"';
      ctx.fillStyle = '#f59e0b';
      ctx.fillText('CLINICAL AUDIT REPLAY', gx2 + 50, gy2 + 178);
      ctx.font = '800 20px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('100% IMMUTABLE LOG', gx2 + 50, gy2 + 204);

      ctx.restore();
    }

    // ==========================================
    // SCENE 5 (17.6s - 22.0s): CAREBRIDGE HOOK CLIMAX
    // ==========================================
    function drawScene5(t) {
      const localT = t - 17.6;
      const fadeIn = Math.min(1, localT / 0.6);
      const fadeOut = localT > 3.6 ? Math.max(0, (4.4 - localT) / 0.8) : 1;
      const alpha = fadeIn * fadeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Center Stage Optical Glow Burst
      const burstR = 360 + Math.sin(localT * 4) * 30;
      const burstGrad = ctx.createRadialGradient(W / 2, 400, 20, W / 2, 400, burstR);
      burstGrad.addColorStop(0, 'rgba(225, 29, 72, 0.45)');
      burstGrad.addColorStop(0.4, 'rgba(6, 182, 212, 0.2)');
      burstGrad.addColorStop(1, 'rgba(6, 9, 19, 0)');
      ctx.fillStyle = burstGrad;
      ctx.beginPath();
      ctx.arc(W / 2, 400, burstR, 0, Math.PI * 2);
      ctx.fill();

      // Brand Symbol: Glowing Pulse Shield & Heart-Cross
      const logoX = W / 2;
      const logoY = 320;
      ctx.save();
      ctx.shadowColor = '#e11d48';
      ctx.shadowBlur = 32;

      // Pulsing emblem circle
      ctx.beginPath();
      ctx.arc(logoX, logoY, 70, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(225, 29, 72, 0.2)';
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();

      // Medical Heart Cross inside emblem
      ctx.fillStyle = '#ffffff';
      // Cross horizontal
      ctx.fillRect(logoX - 32, logoY - 10, 64, 20);
      // Cross vertical
      ctx.fillRect(logoX - 10, logoY - 32, 20, 64);
      ctx.restore();

      // Big Brand Typography
      ctx.textAlign = 'center';
      ctx.font = '900 96px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.6)';
      ctx.shadowBlur = 30;
      ctx.fillText('CAREBRIDGE.', W / 2, 490);
      ctx.shadowBlur = 0;

      // Subtitle
      ctx.font = '700 28px "Plus Jakarta Sans"';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('Regional Healthcare Mission Control & Emergency Response', W / 2, 545);

      // Impact Pillars / Metrics
      const pillY = 620;
      const pillW = 380;
      const pillH = 75;
      const pSpacing = 36;
      const startPillX = (W - (pillW * 3 + pSpacing * 2)) / 2;

      // Pill 1
      drawCard(startPillX, pillY, pillW, pillH, 38, 0.8, 'rgba(6, 182, 212, 0.4)');
      ctx.font = '800 22px "Outfit"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('⚡ 0s LOGIN FRICTION', startPillX + pillW / 2, pillY + 36);
      ctx.font = '600 13px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Zero-Delay Public SOS', startPillX + pillW / 2, pillY + 58);

      // Pill 2
      drawCard(startPillX + pillW + pSpacing, pillY, pillW, pillH, 38, 0.8, 'rgba(244, 63, 94, 0.4)');
      ctx.font = '800 22px "Outfit"';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('⏱️ 62% FASTER INTAKE', startPillX + pillW + pSpacing + pillW / 2, pillY + 36);
      ctx.font = '600 13px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Algorithmic Triage Allocation', startPillX + pillW + pSpacing + pillW / 2, pillY + 58);

      // Pill 3
      drawCard(startPillX + (pillW + pSpacing) * 2, pillY, pillW, pillH, 38, 0.8, 'rgba(16, 185, 129, 0.4)');
      ctx.font = '800 22px "Outfit"';
      ctx.fillStyle = '#10b981';
      ctx.fillText('🏥 100% REAL-TIME BEDS', startPillX + (pillW + pSpacing) * 2 + pillW / 2, pillY + 36);
      ctx.font = '600 13px "JetBrains Mono"';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Live Regional Capacity Sync', startPillX + (pillW + pSpacing) * 2 + pillW / 2, pillY + 58);

      // Call to action button box
      const ctaY = 750;
      const ctaW = 680;
      const ctaH = 80;
      const ctaX = (W - ctaW) / 2;

      const ctaGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
      ctaGrad.addColorStop(0, '#e11d48');
      ctaGrad.addColorStop(1, '#be123c');

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 40);
      ctx.fillStyle = ctaGrad;
      ctx.shadowColor = '#e11d48';
      ctx.shadowBlur = 28;
      ctx.fill();
      ctx.restore();

      ctx.font = '800 24px "Outfit"';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('EXPLORE THE LIVE MISSION CONTROL SYSTEM', W / 2, ctaY + 48);

      // URL Pill
      ctx.font = '700 18px "JetBrains Mono"';
      ctx.fillStyle = '#06b6d4';
      ctx.fillText('👉 https://carebridge-5zro.onrender.com/', W / 2, 875);

      ctx.font = '500 16px "Plus Jakarta Sans"';
      ctx.fillStyle = '#64748b';
      ctx.fillText('Saving critical minutes when it matters most.', W / 2, 915);

      ctx.restore();
    }

    // Main Draw Function per frame
    window.renderFrame = function(frameIdx) {
      const t = frameIdx / FPS;

      ctx.clearRect(0, 0, W, H);
      drawGlobalBackground(t);

      if (t < 4.4) {
        drawScene1(t);
      } else if (t < 8.8) {
        drawScene2(t);
      } else if (t < 13.2) {
        drawScene3(t);
      } else if (t < 17.6) {
        drawScene4(t);
      } else {
        drawScene5(t);
      }
    };

    // Video Recording Method
    window.startRecording = async function(mimeType) {
      initAudio();
      scheduleAudioTrack();

      const vStream = canvas.captureStream(FPS);
      const combined = new MediaStream([
        ...vStream.getVideoTracks(),
        ...audioDest.stream.getAudioTracks()
      ]);

      const recorder = new MediaRecorder(combined, {
        mimeType: mimeType,
        videoBitsPerSecond: 10000000 // 10 Mbps pristine quality
      });

      const chunks = [];
      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      return new Promise((resolve, reject) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64Data = reader.result.split(',')[1];
            resolve(base64Data);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        };

        recorder.start();

        let currentFrame = 0;
        const interval = setInterval(() => {
          window.renderFrame(currentFrame);
          currentFrame++;
          if (currentFrame >= TOTAL_FRAMES) {
            clearInterval(interval);
            setTimeout(() => {
              recorder.stop();
            }, 300);
          }
        }, 1000 / FPS);
      });
    };

    // Save single poster frame
    window.capturePoster = function() {
      window.renderFrame(Math.round(20.0 * FPS)); // Scene 5 climax
      return canvas.toDataURL('image/png').split(',')[1];
    };

    // Ready signal
    document.fonts.ready.then(() => {
      window.__APP_READY__ = true;
      // Draw first frame
      window.renderFrame(0);
    });
  </script>
</body>
</html>
"""

def generate():
    print("🚀 Initializing CareBridge Motion Graphics Generator...")
    temp_html_path = os.path.join(PUBLIC_DIR, 'render_template.html')
    with open(temp_html_path, 'w', encoding='utf-8') as f:
        f.write(HTML_CONTENT)

    with sync_playwright() as p:
        print("🖥️  Launching Headless Chromium...")
        browser = p.chromium.launch(
            executable_path='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            headless=True,
            args=[
                '--autoplay-policy=no-user-gesture-required',
                '--disable-web-security',
                '--allow-file-access-from-files'
            ]
        )
        page = browser.new_page(viewport={'width': 1920, 'height': 1080})
        page.goto(f'file://{temp_html_path}')
        print("⏳ Waiting for fonts and assets...")
        page.wait_for_function('window.__APP_READY__ === true', timeout=15000)

        # 1. Export Poster Image
        print("📸 Capturing High-Resolution 1080p Poster Image...")
        b64_poster = page.evaluate('() => window.capturePoster()')
        poster_path = os.path.join(PUBLIC_DIR, 'carebridge-hook-poster.png')
        with open(poster_path, 'wb') as f:
            f.write(base64.b64decode(b64_poster))
        shutil.copy(poster_path, os.path.join(DIST_DIR, 'carebridge-hook-poster.png'))
        print(f"✅ Poster saved to {poster_path} ({os.path.getsize(poster_path)} bytes)")

        # 2. Render MP4
        print("🎬 Recording Full HD MP4 Video with Audio (22 seconds @ 60 FPS)...")
        b64_mp4 = page.evaluate('() => window.startRecording("video/mp4")')
        mp4_path = os.path.join(PUBLIC_DIR, 'carebridge-hook.mp4')
        with open(mp4_path, 'wb') as f:
            f.write(base64.b64decode(b64_mp4))
        shutil.copy(mp4_path, os.path.join(DIST_DIR, 'carebridge-hook.mp4'))
        print(f"✅ MP4 Video saved to {mp4_path} ({os.path.getsize(mp4_path)} bytes)")

        # 3. Reload page and render WebM
        page.reload()
        page.wait_for_function('window.__APP_READY__ === true', timeout=15000)
        print("🎬 Recording Full HD WebM Video with Audio (22 seconds @ 60 FPS)...")
        b64_webm = page.evaluate('() => window.startRecording("video/webm")')
        webm_path = os.path.join(PUBLIC_DIR, 'carebridge-hook.webm')
        with open(webm_path, 'wb') as f:
            f.write(base64.b64decode(b64_webm))
        shutil.copy(webm_path, os.path.join(DIST_DIR, 'carebridge-hook.webm'))
        print(f"✅ WebM Video saved to {webm_path} ({os.path.getsize(webm_path)} bytes)")

        browser.close()

    print("\n🎉 VIDEO GENERATION COMPLETE!")
    print(f"📁 MP4:  {mp4_path} ({round(os.path.getsize(mp4_path) / (1024*1024), 2)} MB)")
    print(f"📁 WebM: {webm_path} ({round(os.path.getsize(webm_path) / (1024*1024), 2)} MB)")
    print(f"📁 Poster: {poster_path}")

if __name__ == '__main__':
    generate()
