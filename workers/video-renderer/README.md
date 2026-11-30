# StoLatCi.pl Video Renderer Worker

Izolowany worker Docker z `ffmpeg` + `ffprobe` do montażu:
- pełnego teledysku `16:9` (`1920×1080`, z 5 scen po 5 s + kartką start/koniec + MP3),
- rolki `9:16` (`1080×1920`, 30 s) z 3-sekundowej pętli animacji kartki `9:16`.

Opcjonalne `alignedWords` zawiera słowa oraz czasy `startS` i `endS` w sekundach dla wybranego nagrania Kie. Worker wypala napisy karaoke w pełnym klipie i dedykowanej rolce. Bez synchronizacji montuje wideo bez napisów. Po aktualizacji należy wdrożyć zarówno aplikację, jak i worker z filtrem FFmpeg `ass` (libass).

## Wdrożenie (Railway / Fly.io / VPS)

1. Ustaw Root Directory na `workers/video-renderer`.
2. Ustaw zmienne środowiskowe:
   - `VIDEO_WORKER_SECRET` (losowy sekret współdzielony z Next.js na Vercel)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. W Supabase utwórz prywatne buckety: `audio` i `video`.
4. W Vercel ustaw `VIDEO_WORKER_URL` oraz `VIDEO_WORKER_SECRET`.
