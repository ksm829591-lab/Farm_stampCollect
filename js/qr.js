/**
 * QR 코드 스캔(카메라 + jsQR) 및 QR 코드 생성/다운로드 유틸리티
 */
(function (global) {
  let mediaStream = null;
  let rafId = null;
  let scanning = false;

  const QrHelper = {
    isCameraSupported() {
      return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    },

    async startCameraScan(videoEl, canvasEl, onDetected, onError) {
      this.stopCameraScan();

      if (!this.isCameraSupported()) {
        onError({
          type: 'unsupported',
          title: '카메라를 지원하지 않는 환경이에요',
          desc: '모바일 기본 브라우저(Safari, Chrome) 또는 HTTPS 환경에서 접속해 주세요.'
        });
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });

        videoEl.srcObject = mediaStream;
        await videoEl.play();
        scanning = true;

        const ctx = canvasEl.getContext('2d', { willReadFrequently: true });

        const tick = () => {
          if (!scanning) return;
          if (videoEl.readyState === videoEl.HAVE_ENOUGH_DATA) {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
            ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);

            if (typeof global.jsQR === 'function') {
              const imgData = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
              const code = global.jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert'
              });
              if (code && code.data) {
                this.stopCameraScan();
                onDetected(code.data);
                return;
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      } catch (err) {
        this.stopCameraScan();
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          onError({
            type: 'denied',
            title: '카메라 권한이 거부되었어요',
            desc: '브라우저 설정에서 카메라 권한을 허용한 뒤 다시 시도해 주세요.'
          });
        } else {
          onError({
            type: 'error',
            title: '카메라를 열 수 없어요',
            desc: '다른 앱에서 카메라를 사용 중이거나 기기에서 카메라를 찾을 수 없어요.'
          });
        }
      }
    },

    stopCameraScan() {
      scanning = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
        mediaStream = null;
      }
    },

    /**
     * QR 코드 캔버스 생성 (장소 이름 라벨 포함)
     */
    renderQrCanvas(holderEl, payloadText, labelText) {
      holderEl.innerHTML = '';
      if (typeof global.qrcode !== 'function') {
        holderEl.innerHTML = '<p style="color:#e5484d">QR 생성 라이브러리를 불러오지 못했습니다.</p>';
        return null;
      }

      const qr = global.qrcode(0, 'M');
      qr.addData(payloadText);
      qr.make();

      const moduleCount = qr.getModuleCount();
      const cellSize = 6;
      const margin = 20;
      const qrSize = moduleCount * cellSize;
      const footerH = 38;

      const canvas = document.createElement('canvas');
      canvas.width = qrSize + margin * 2;
      canvas.height = qrSize + margin * 2 + footerH;

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#1f2d24';
      for (let r = 0; r < moduleCount; r++) {
        for (let c = 0; c < moduleCount; c++) {
          if (qr.isDark(r, c)) {
            ctx.fillRect(margin + c * cellSize, margin + r * cellSize, cellSize, cellSize);
          }
        }
      }

      ctx.fillStyle = '#2d2a24';
      ctx.font = 'bold 16px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labelText, canvas.width / 2, qrSize + margin + 26);

      holderEl.appendChild(canvas);
      return canvas;
    },

    downloadCanvasPng(canvas, filename) {
      if (!canvas) return;
      const link = document.createElement('a');
      link.download = filename;
      link.href = canvas.toDataURL('image/png');
      link.click();
    }
  };

  global.QrHelper = QrHelper;
})(window);
