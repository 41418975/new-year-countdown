/* ============================================================
   Enhancements: stage mode, parameterized sharing, poster export
   Loaded after script.js and uses the existing window.countdownTimer.
   ============================================================ */
(function () {
    'use strict';

    const THEMES = ['festival', 'neon', 'luxury', 'space', 'soft', 'dusk', 'red', 'blue', 'purple', 'gold', 'emerald', 'black'];
    let timer = null;
    let stageIdleTimer = null;
    let posterCanvas = null;
    let hiddenPluginEls = [];
    let hiddenPluginSet = new Set();

    const $ = (id) => document.getElementById(id);
    const pad2 = (n) => String(n).padStart(2, '0');

    function parseParamDate(value) {
        if (!value) return null;
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        const date = match
            ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0)
            : new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDateParam(date) {
        return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    }

    function getCurrentTheme() {
        const cls = Array.from(document.body.classList).find((name) => name.indexOf('theme-') === 0);
        return cls ? cls.slice(6) : 'festival';
    }

    function buildShareUrl() {
        const url = new URL(window.location.origin + window.location.pathname);
        if (timer && timer.targetDate) {
            url.searchParams.set('date', formatDateParam(timer.targetDate));
        }
        if (timer && timer.eventName) {
            url.searchParams.set('name', timer.eventName);
        }
        url.searchParams.set('theme', getCurrentTheme());
        return url.toString();
    }

    function applyThemeDirect(theme) {
        let tries = 0;
        const attempt = () => {
            if (timer.themeChanging && tries < 20) {
                tries += 1;
                setTimeout(attempt, 200);
                return;
            }
            THEMES.forEach((name) => document.body.classList.remove(`theme-${name}`));
            document.body.classList.add(`theme-${theme}`);
            timer.selectedColorTheme = theme;
            document.querySelectorAll('.color-theme-btn').forEach((button) => {
                button.classList.toggle('active', button.dataset.theme === theme);
            });
            timer.updateThemePreview?.();
            window.dispatchEvent(new Event('resize'));
        };
        setTimeout(attempt, 500);
    }

    function applyUrlParams() {
        if (!timer) return;
        const params = new URLSearchParams(window.location.search);
        const paramDate = parseParamDate(params.get('date'));

        if (paramDate && paramDate.getTime() > Date.now()) {
            clearInterval(timer.timerInterval);
            timer.targetDate = paramDate;
            timer.eventName = (params.get('name') || '').trim();
            timer.isCelebrating = false;
            $('countdownContainer')?.classList.remove('hidden');
            $('celebrationContainer')?.classList.add('hidden');
            timer.updateTargetYear();
            timer.updateYearProgress();
            timer.startCountdown();
        }

        const theme = params.get('theme');
        if (theme && THEMES.includes(theme)) {
            applyThemeDirect(theme);
        }
    }

    /* ---------------- Stage mode ---------------- */
    function updateStageParam(enabled) {
        const url = new URL(window.location.href);
        if (enabled) {
            url.searchParams.set('stage', '1');
        } else {
            url.searchParams.delete('stage');
        }
        window.history.replaceState({}, '', url.toString());
    }

    function resetStageIdle() {
        if (!document.body.classList.contains('stage-mode')) return;
        document.body.classList.remove('cursor-hidden');
        clearTimeout(stageIdleTimer);
        stageIdleTimer = setTimeout(() => {
            if (document.body.classList.contains('stage-mode')) {
                document.body.classList.add('cursor-hidden');
            }
        }, 2600);
    }

    function hideMusicWidgets() {
        const selectors = ['.lyrics-control-box', '.music-player-box', '.fullscreen-lyrics-dialog', '.player-render-stage'];
        const walk = (root) => {
            selectors.forEach((selector) => {
                root.querySelectorAll(selector).forEach((element) => {
                    if (hiddenPluginSet.has(element)) return;
                    hiddenPluginSet.add(element);
                    hiddenPluginEls.push({ element, display: element.style.display });
                    element.style.setProperty('display', 'none', 'important');
                });
            });
            root.querySelectorAll('*').forEach((element) => {
                if (element.shadowRoot) walk(element.shadowRoot);
            });
        };
        walk(document);
    }

    function restoreMusicWidgets() {
        hiddenPluginEls.forEach(({ element, display }) => {
            element.style.display = display;
        });
        hiddenPluginEls = [];
        hiddenPluginSet.clear();
    }

    function enterStageMode() {
        if (document.body.classList.contains('stage-mode')) return;
        closeAllOverlays();
        $('musicPlayPrompt')?.classList.add('hidden');
        document.body.classList.add('stage-mode');
        hideMusicWidgets();
        setTimeout(hideMusicWidgets, 900);
        updateStageParam(true);
        resetStageIdle();

        const root = document.documentElement;
        if (root.requestFullscreen && !document.fullscreenElement) {
            root.requestFullscreen().catch(() => {});
        }
        window.dispatchEvent(new Event('resize'));
    }

    function exitStageMode() {
        if (!document.body.classList.contains('stage-mode')) return;
        document.body.classList.remove('stage-mode', 'cursor-hidden');
        clearTimeout(stageIdleTimer);
        restoreMusicWidgets();
        updateStageParam(false);
        if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
        window.dispatchEvent(new Event('resize'));
    }

    function closeAllOverlays() {
        ['settingsPanel', 'languagePanel', 'eventsPanel', 'sharePanel', 'historyPanel', 'posterPanel'].forEach((id) => {
            $(id)?.classList.add('hidden');
        });
    }

    function setupStageMode() {
        $('stageBtn')?.addEventListener('click', enterStageMode);
        $('stageExitBtn')?.addEventListener('click', exitStageMode);

        document.addEventListener('keydown', (event) => {
            const tag = event.target && event.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

            if (event.key === 'Escape' && document.body.classList.contains('stage-mode')) {
                exitStageMode();
            } else if ((event.key === 'f' || event.key === 'F') && !event.metaKey && !event.ctrlKey && !event.altKey) {
                event.preventDefault();
                if (document.body.classList.contains('stage-mode')) {
                    exitStageMode();
                } else {
                    enterStageMode();
                }
            }
        });

        document.addEventListener('mousemove', resetStageIdle, { passive: true });
        document.addEventListener('touchstart', resetStageIdle, { passive: true });

        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && document.body.classList.contains('stage-mode')) {
                exitStageMode();
            }
        });

        if (new URLSearchParams(window.location.search).get('stage') === '1') {
            setTimeout(enterStageMode, 900);
        }
    }

    /* ---------------- Share link patching ---------------- */
    function patchShareManager() {
        const manager = timer.shareManager;
        if (!manager) return;

        manager.updateShareContent = function () {
            const eventName = timer.eventName || i18nManager.t('siteTitle');
            const shareUrl = buildShareUrl();
            const targetDate = timer.targetDate;

            const nameEl = $('shareEventName');
            if (nameEl) nameEl.textContent = eventName;
            const d = $('shareDays');
            if (d) d.textContent = $('days')?.textContent || '00';
            const h = $('shareHours');
            if (h) h.textContent = $('hours')?.textContent || '00';
            const m = $('shareMinutes');
            if (m) m.textContent = $('minutes')?.textContent || '00';
            const dateEl = $('shareTargetDate');
            if (dateEl) {
                dateEl.textContent = targetDate
                    ? `${i18nManager.t('target')}: ${this.formatDateShort(targetDate)}`
                    : '';
            }

            const urlInput = $('shareUrlInput');
            if (urlInput) urlInput.value = shareUrl;

            const textArea = $('shareText');
            if (textArea) {
                textArea.value = `🎊 ${eventName}\n${i18nManager.t('countdownTitle')}\n${d ? d.textContent : '00'}${i18nManager.t('days')} ${h ? h.textContent : '00'}${i18nManager.t('hours')} ${m ? m.textContent : '00'}${i18nManager.t('minutes')}\n📅 ${targetDate ? this.formatDateShort(targetDate) : ''}\n\n${i18nManager.t('shareTogether')}\n${shareUrl}`;
            }
        };

        manager.generateQRCode = function () {};

        manager.shareToPlatform = function (platform) {
            const shareUrl = buildShareUrl();
            const eventName = timer.eventName || i18nManager.t('siteTitle');
            const title = `🎊 ${eventName}`;
            const text = `${i18nManager.t('countdownTitle')} ${$('days')?.textContent || '00'}${i18nManager.t('days')} ${$('hours')?.textContent || '00'}${i18nManager.t('hours')} ${$('minutes')?.textContent || '00'}${i18nManager.t('minutes')}，${i18nManager.t('shareTogether')}！`;

            let shareLink = '';
            switch (platform) {
                case 'wechat':
                    this.showToast(i18nManager.t('wechatShareHint'));
                    return;
                case 'weibo':
                    shareLink = `https://service.weibo.com/share/share.php?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title + ' ' + text)}`;
                    break;
                case 'qq':
                    shareLink = `https://connect.qq.com/widget/shareqq/index.html?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&desc=${encodeURIComponent(text)}`;
                    break;
                case 'qzone':
                    shareLink = `https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}&desc=${encodeURIComponent(text)}`;
                    break;
            }
            if (shareLink) window.open(shareLink, '_blank', 'width=600,height=500');
        };
    }

    /* ---------------- Poster ---------------- */
    function getThemeTokens() {
        const cs = getComputedStyle(document.body);
        const read = (name, fallback) => (cs.getPropertyValue(name) || fallback).trim();
        return {
            start: read('--bg-gradient-start', '#12061F'),
            mid: read('--bg-gradient-mid', '#1D0B38'),
            end: read('--bg-gradient-end', '#2E1350'),
            aurora1: read('--aurora-1', 'rgba(124,58,237,0.6)'),
            aurora2: read('--aurora-2', 'rgba(249,115,22,0.3)'),
            aurora3: read('--aurora-3', 'rgba(56,189,248,0.2)'),
            primary: read('--primary-color', '#8B5CF6'),
            secondary: read('--secondary-color', '#C4B5FD'),
            accent: read('--accent-color', '#F97316')
        };
    }

    function roundRect(ctx, x, y, width, height, radius) {
        const r = Math.min(radius, width / 2, height / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + width, y, x + width, y + height, r);
        ctx.arcTo(x + width, y + height, x, y + height, r);
        ctx.arcTo(x, y + height, x, y, r);
        ctx.arcTo(x, y, x + width, y, r);
        ctx.closePath();
    }

    function fitText(ctx, text, x, y, maxWidth, baseSize, weight, color, align) {
        let size = baseSize;
        ctx.textAlign = align || 'left';
        ctx.textBaseline = 'middle';
        do {
            ctx.font = `${weight} ${size}px Sora, "PingFang SC", "Microsoft YaHei", sans-serif`;
            if (ctx.measureText(text).width <= maxWidth || size <= 24) break;
            size -= 2;
        } while (size > 24);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
        return size;
    }

    function drawStar(ctx, cx, cy, outer, inner) {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const radius = i % 2 === 0 ? outer : inner;
            const angle = (Math.PI / 4) * i - Math.PI / 2;
            const x = cx + Math.cos(angle) * radius;
            const y = cy + Math.sin(angle) * radius;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
    }

    function drawClockMark(ctx, cx, cy, size) {
        const clockX = cx - size * 0.04;
        const clockY = cy + size * 0.05;
        const radius = size * 0.29;
        ctx.save();
        ctx.strokeStyle = '#FFFFFF';
        ctx.fillStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(2, size * 0.055);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath();
        ctx.arc(clockX, clockY, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(clockX, clockY - radius * 0.52);
        ctx.lineTo(clockX, clockY);
        ctx.lineTo(clockX + radius * 0.55, clockY + radius * 0.35);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(clockX, clockY, size * 0.035, 0, Math.PI * 2);
        ctx.fill();

        drawStar(ctx, cx + size * 0.34, cy - size * 0.30, size * 0.16, size * 0.055);
        ctx.fill();
        ctx.restore();
    }

    function drawQRCode(ctx, text, x, y, size, darkColor) {
        if (typeof window.qrcode !== 'function') return false;
        try {
            const qr = window.qrcode(0, 'M');
            qr.addData(text);
            qr.make();
            const count = qr.getModuleCount();
            const cell = Math.floor(size / count);
            const offsetX = x + (size - cell * count) / 2;
            const offsetY = y + (size - cell * count) / 2;
            ctx.fillStyle = '#FFFFFF';
            roundRect(ctx, x - 14, y - 14, size + 28, size + 28, 20);
            ctx.fill();
            ctx.fillStyle = darkColor;
            for (let row = 0; row < count; row++) {
                for (let col = 0; col < count; col++) {
                    if (qr.isDark(row, col)) {
                        ctx.fillRect(offsetX + col * cell, offsetY + row * cell, cell, cell);
                    }
                }
            }
            return true;
        } catch (error) {
            console.warn('QR code failed:', error);
            return false;
        }
    }

    function renderPoster() {
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 1920;
        const ctx = canvas.getContext('2d');
        const tokens = getThemeTokens();
        const isLight = document.body.classList.contains('theme-soft');
        const textColor = isLight ? '#7A1049' : '#FFFFFF';
        const mutedColor = isLight ? 'rgba(122,16,73,0.55)' : 'rgba(255,255,255,0.55)';
        const faintColor = isLight ? 'rgba(122,16,73,0.10)' : 'rgba(255,255,255,0.09)';

        const bg = ctx.createLinearGradient(0, 0, 1080, 1920);
        bg.addColorStop(0, tokens.start);
        bg.addColorStop(0.52, tokens.mid);
        bg.addColorStop(1, tokens.end);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 1080, 1920);

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const blobs = [
            [180, 220, 620, tokens.aurora1],
            [980, 420, 520, tokens.aurora2],
            [540, 1720, 680, tokens.aurora3]
        ];
        blobs.forEach(([x, y, r, color]) => {
            const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
            glow.addColorStop(0, color);
            glow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, 1080, 1920);
        });
        ctx.restore();

        ctx.strokeStyle = faintColor;
        ctx.lineWidth = 1;
        for (let x = 0; x <= 1080; x += 108) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, 1920);
            ctx.stroke();
        }
        for (let y = 0; y <= 1920; y += 108) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(1080, y);
            ctx.stroke();
        }

        for (let i = 0; i < 90; i++) {
            const x = Math.random() * 1080;
            const y = Math.random() * 1920;
            const r = Math.random() * 2.2 + 0.8;
            ctx.globalAlpha = Math.random() * 0.45 + 0.12;
            ctx.fillStyle = isLight ? 'rgba(190,24,93,0.55)' : 'rgba(255,255,255,0.9)';
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        const logoGradient = ctx.createLinearGradient(72, 78, 150, 156);
        logoGradient.addColorStop(0, tokens.primary);
        logoGradient.addColorStop(1, tokens.accent);
        ctx.fillStyle = logoGradient;
        roundRect(ctx, 72, 78, 78, 78, 22);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        drawClockMark(ctx, 111, 117, 54);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = textColor;
        ctx.font = '700 38px Sora, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(i18nManager.t('siteTitle'), 172, 106);
        ctx.fillStyle = mutedColor;
        ctx.font = '600 16px Sora, sans-serif';
        ctx.letterSpacing = '5px';
        ctx.fillText('NEW YEAR COUNTDOWN', 174, 143);
        ctx.letterSpacing = '0px';

        const title = ($('countdownTitle')?.textContent || i18nManager.t('countdownTitle')).trim();
        fitText(ctx, title, 540, 336, 920, 72, 700, textColor, 'center');

        const dateText = $('targetYear')?.textContent || '';
        if (dateText) {
            ctx.font = '500 26px Sora, "PingFang SC", sans-serif';
            const dateWidth = ctx.measureText(dateText).width + 72;
            ctx.fillStyle = isLight ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.06)';
            roundRect(ctx, 540 - dateWidth / 2, 386, dateWidth, 56, 28);
            ctx.fill();
            ctx.strokeStyle = faintColor;
            ctx.stroke();
            ctx.fillStyle = mutedColor;
            ctx.textAlign = 'center';
            ctx.fillText(dateText, 540, 415);
        }

        const values = [
            [$('days')?.textContent || '00', i18nManager.t('days'), 'D'],
            [$('hours')?.textContent || '00', i18nManager.t('hours'), 'H'],
            [$('minutes')?.textContent || '00', i18nManager.t('minutes'), 'M'],
            [$('seconds')?.textContent || '00', i18nManager.t('seconds'), 'S']
        ];
        const cardWidth = 228;
        const gap = 24;
        const startX = (1080 - (cardWidth * 4 + gap * 3)) / 2;
        const cardY = 520;
        const cardHeight = 300;

        values.forEach(([value, label, code], index) => {
            const x = startX + index * (cardWidth + gap);
            ctx.fillStyle = isLight ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.065)';
            roundRect(ctx, x, cardY, cardWidth, cardHeight, 30);
            ctx.fill();
            ctx.strokeStyle = isLight ? 'rgba(157,23,77,0.12)' : 'rgba(255,255,255,0.11)';
            ctx.lineWidth = 2;
            ctx.stroke();

            const accent = [tokens.primary, tokens.secondary, tokens.accent, tokens.accent][index];
            const lineGradient = ctx.createLinearGradient(x, 0, x + cardWidth, 0);
            lineGradient.addColorStop(0, 'rgba(255,255,255,0)');
            lineGradient.addColorStop(0.5, accent);
            lineGradient.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = lineGradient;
            roundRect(ctx, x + 26, cardY, cardWidth - 52, 4, 2);
            ctx.fill();

            fitText(ctx, value, x + cardWidth / 2, cardY + 128, cardWidth - 34, 104, 700, textColor, 'center');
            ctx.fillStyle = mutedColor;
            ctx.font = '600 22px Sora, "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`${label}  ·  ${code}`, x + cardWidth / 2, cardY + 236);
        });

        const qrSize = 264;
        const qrX = 540 - qrSize / 2;
        const qrY = 1004;
        ctx.fillStyle = mutedColor;
        ctx.font = '600 28px Sora, "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i18nManager.t('scanToView'), 540, 952);

        const shareUrl = buildShareUrl();
        const hasQR = drawQRCode(ctx, shareUrl, qrX, qrY, qrSize, '#170F26');
        if (!hasQR) {
            ctx.fillStyle = '#FFFFFF';
            roundRect(ctx, qrX - 14, qrY - 14, qrSize + 28, qrSize + 28, 20);
            ctx.fill();
            ctx.fillStyle = '#170F26';
            ctx.font = '500 22px Sora, sans-serif';
            ctx.fillText('countdown', 540, qrY + qrSize / 2);
        }

        ctx.fillStyle = mutedColor;
        ctx.font = '500 22px Sora, sans-serif';
        ctx.fillText(new URL(shareUrl).host, 540, qrY + qrSize + 66);

        ctx.strokeStyle = faintColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(390, 1450);
        ctx.lineTo(690, 1450);
        ctx.stroke();

        ctx.save();
        ctx.fillStyle = tokens.accent;
        drawStar(ctx, 540, 1450, 9, 3.5);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = textColor;
        ctx.font = '600 32px Sora, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(i18nManager.t('posterWish'), 540, 1518);

        ctx.strokeStyle = faintColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(72, 1760);
        ctx.lineTo(1008, 1760);
        ctx.stroke();

        ctx.fillStyle = mutedColor;
        ctx.font = '500 22px Sora, "PingFang SC", sans-serif';
        ctx.fillText(`${i18nManager.t('siteTitle')} · ${new URL(shareUrl).host}`, 540, 1810);

        return canvas;
    }

    async function openPoster() {
        const panel = $('posterPanel');
        const button = $('generatePosterBtn');
        if (!panel) return;
        try {
            if (button) {
                button.disabled = true;
                button.textContent = '...';
            }
            if (document.fonts && document.fonts.ready) {
                await document.fonts.ready;
            }
            posterCanvas = renderPoster();
            const image = $('posterImage');
            if (image) image.src = posterCanvas.toDataURL('image/png');
            panel.classList.remove('hidden');
        } catch (error) {
            console.error('Poster generation failed:', error);
            timer?.shareManager?.showToast?.('海报生成失败，请重试');
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = i18nManager.t('generatePoster');
            }
        }
    }

    function downloadPoster() {
        if (!posterCanvas) return;
        posterCanvas.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const date = timer && timer.targetDate ? formatDateParam(timer.targetDate) : 'countdown';
            link.href = url;
            link.download = `countdown-poster-${date}.png`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
        }, 'image/png');
    }

    function collageUrl() {
        return new URL('collage.html', window.location.href).href;
    }

    function openPosterInCollage() {
        if (!posterCanvas) return;
        const dataUrl = posterCanvas.toDataURL('image/jpeg', 0.92);
        const date = timer && timer.targetDate ? formatDateParam(timer.targetDate) : 'share';
        const fileName = `countdown-poster-${date}.jpg`;

        try {
            sessionStorage.setItem('countdown-collage-poster', JSON.stringify({ dataUrl, fileName }));
        } catch (error) {
            timer?.shareManager?.showToast?.('海报过大，请先下载后手动上传');
            return;
        }

        window.location.href = collageUrl();
    }

    function setupCollage() {
        $('posterToCollageBtn')?.addEventListener('click', openPosterInCollage);
    }

    function setupPoster() {
        $('generatePosterBtn')?.addEventListener('click', openPoster);
        $('closePoster')?.addEventListener('click', () => $('posterPanel')?.classList.add('hidden'));
        $('closePosterBtn')?.addEventListener('click', () => $('posterPanel')?.classList.add('hidden'));
        $('downloadPosterBtn')?.addEventListener('click', downloadPoster);
        $('posterPanel')?.addEventListener('click', (event) => {
            if (event.target === $('posterPanel')) {
                $('posterPanel').classList.add('hidden');
            }
        });
    }

    function init() {
        timer = window.countdownTimer;
        if (!timer) return;
        applyUrlParams();
        patchShareManager();
        setupStageMode();
        setupPoster();
        setupCollage();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0));
    } else {
        setTimeout(init, 0);
    }
})();
