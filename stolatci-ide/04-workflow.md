# Proces produkcji i publikacji

## Panel operatora — 3 kliknięcia
1. „Rozpocznij produkcję” — generuj tekst, waliduj, zleć Suno i pobierz warianty. Statusy i błędy aktualizują się automatycznie.
2. „Zatwierdź i renderuj” — operator odsłuchuje wariant, wybiera go (można połączyć wybór z przyciskiem), renderuje film i miniaturę oraz przygotowuje metadane.
3. „Opublikuj i wyślij” — po podglądzie filmu i potwierdzeniu zgody klienta wysyła publiczny film na YouTube, ustawia miniaturę i po potwierdzeniu gotowości wysyła mail.

Kliknięcia nie obejmują wyjątków wymagających poprawek lub ponownej autoryzacji. Klient nie wykonuje żadnych dodatkowych kroków po zamówieniu.

## Stany
paid → queued → lyrics_generating → lyrics_ready → audio_generating → audio_review → video_rendering → video_review → youtube_uploading → youtube_processing → published → email_sending → completed. Dodatkowo failed, retry_scheduled, cancelled, consent_required, email_failed. Przejścia kontrolowane po stronie serwera; wznowienie od ostatniego trwałego artefaktu, bez ponownego generowania gotowych elementów.

## Dane (dopasować do istniejącej bazy)
orders: id, payment_status, occasion, recipient_public_name, public_details, contact_email, consent_version, consent_at, status.
productions: id, order_id, prompt_version, seed, parameters_json, title, lyrics, state, selected_track_id, video_key, thumbnail_key, youtube_video_id, youtube_url, attempts, last_error, timestamps.
tracks: id, production_id, provider_job_id, provider_track_id, audio_key, duration, qc_json.
jobs: id, production_id, type, idempotency_key, state, attempts, lease_until, next_attempt_at.
email_events: production_id, template_version, provider_message_id, status, sent_at.
Unikalne klucze na zamówienie/wersję produkcji, zadania idempotentne i wysyłkę maila. Kolejka trwała, blokada przed równoległą publikacją, retry z backoff i dead-letter. W przypadku niejednoznacznego wyniku uploadu najpierw uzgodnij stan z YouTube; nie wysyłaj ponownie w ciemno.

## YouTube
Użyj YouTube Data API v3, OAuth 2.0 dla kanału marki, minimalne zakresy, zaszyfrowany refresh token. Sprawdź uprawnienia, limity projektu, audyt i możliwość publicznych uploadów — projekty niezweryfikowane mogą mieć ograniczenia prywatności. Wdroż resumable upload, zachowuj stan sesji bez ujawniania w logach. Docelowy privacyStatus=public dla wszystkich zamówień, bez automatycznego przełączania na unlisted. Jeśli publiczna publikacja niemożliwa, zgłoś błąd i nie wysyłaj klientowi maila sukcesu. Weryfikuj status przetwarzania i dostępność publiczną przed wysłaniem maila. Ustaw miniaturę jeśli kanał ma uprawnienia. Ustal prawidłowe oznaczenie treści syntetycznych (muzyka AI) i grupy odbiorców zgodnie z aktualnymi zasadami YouTube; nie oznaczaj automatycznie każdego filmu jako dla dzieci. Nie zakładaj monetyzacji: masowa, powtarzalna produkcja może nie spełniać wymagań programu partnerskiego.

Metadane: tytuł „Sto lat, [imię]! | Piosenka urodzinowa z życzeniami” (dopasuj okazję i odmianę); opis naturalny, krótki, link do Stolatci.pl, bez danych klienta. Tagi tematyczne bez upychania słów. Link https://www.youtube.com/watch?v=VIDEO_ID. Opcjonalnie własna strona filmu, jeżeli istnieje.

## Mail transakcyjny
Temat: Twoja piosenka dla [imię w poprawnej formie] jest gotowa! 🎉
Preheader: Twój muzyczny prezent czeka na odtworzenie.
Nagłówek z logo Stolatci.pl, kremowe tło, bordowy przycisk, złote akcenty, duża klikalna miniatura z nakładką play. Tekst: „Twoja piosenka jest gotowa! Z radością przekazujemy Ci link do wyjątkowego filmu z muzycznymi życzeniami.” Pokaż tytuł, czas trwania i okazję. CTA „Obejrzyj swój film” oraz widoczny klikalny link. Podziękowanie: „Dziękujemy, że wybierasz Stolatci.pl. Mamy nadzieję, że ten muzyczny prezent wywoła wiele uśmiechu i radości!”. Makieta w assets/email-reference.png. To referencja wizualna, nie wysyłaj całego maila jako jednego obrazu.
HTML tabelkowy, inline CSS, max 600–640 px, responsywny, alt tekst, wersja plain text, linki HTTPS, bez osadzonego odtwarzacza i JS. Miniatura hostowana stabilnie. Wyślij po potwierdzeniu publicznej dostępności filmu. Retry samego maila bez ponownego uploadu. Skonfiguruj SPF/DKIM/DMARC dostawcy.

## Bezpieczeństwo i prywatność
Dane kontaktowe oddziel od publicznych. W formularzu jasno pokaż, że film będzie publiczny na YouTube, i jakie informacje zostaną opublikowane. Nie publikuj danych osób trzecich lub dzieci bez odpowiedniej podstawy i wymaganych zgód; ogranicz dane do imienia i ogólnych życzeń. Dodaj procedurę wycofania publikacji i obsługi żądań usunięcia. OAuth i klucze wyłącznie backend. Autoryzacja panelu, audyt, podpisy webhooków, walidacja URL pobierania (SSRF), limity kosztów i współbieżności. W produkcji nie używaj danych testowych.
