import { DemoSong } from "@/types/order";

export const DEMO_SONGS: DemoSong[] = [
  {
    id: "demo-andrzej",
    slug: "andrzej",
    title: "Sto Lat, Andrzeju!",
    occasionLabel: "Urodziny · Dla miłośnika gór",
    subtitle: "Wyjątkowy prezent na 50. urodziny dla pasjonata górskich szlaków",
    image: "/images/andrzej.jpg",
    audioUrl: "/demos/demo-andrzej.mp3",
    videoUrl: "/demos/demo-andrzej.mp4",
    durationLabel: "3:10",
    recipientName: "Andrzej",
    lyricsPreview: [
      "[Refren]",
      "Sto lat, Andrzeju, niech wiatr Ci sprzyja wciąż,",
      "Niech każdy górski szlak prowadzi tam, gdzie chcesz!",
      "Zdrowia, uśmiechu i pięknych, jasnych dni,",
      "Dzisiaj dla Ciebie cały świat śpiewa: Sto lat Ci!",
      "",
      "[Zwrotka 1]",
      "Gdy świt nad Tatrami zapala złoty blask,",
      "Andrzej znów na szlaku, bo w sercu ma ten czas.",
      "Pięćdziesiąt pięknych wiosen, jak szczytów dumny rząd,",
      "Dziś wszyscy przyjaciele śpiewają Ci ten ton!",
    ],
  },
  {
    id: "demo-mama",
    slug: "mama",
    title: "Sto Lat, Mamo!",
    occasionLabel: "Urodziny · Dla kochanej mamy",
    subtitle: "Wzruszająca ballada o cieple domu, kwiatach i wdzięczności",
    image: "/images/ogrod.jpg",
    audioUrl: "/demos/demo-mama.mp3",
    videoUrl: "/demos/demo-mama.mp4",
    durationLabel: "2:00",
    recipientName: "Mama",
    lyricsPreview: [
      "[Refren]",
      "Sto lat, Mamo kochana, niech kwitnie każdy dzień,",
      "Niech spełnia się po cichu Twój najpiękniejszy sen!",
      "Bądź zawsze blisko nas, w radości i bez trosk,",
      "Niech los Ci wynagrodzi Twój każdy dobry krok!",
      "",
      "[Zwrotka 1]",
      "W ogrodzie pełnym róż znów pachnie letni dzień,",
      "Twój uśmiech jak poranek przegania każdy cień.",
      "Za ciepło Twoich dłoni, za serce pełne trosk,",
      "Dziś piosenką dziękujemy za każdy wspólny rok.",
    ],
  },
  {
    id: "demo-tata",
    slug: "tata",
    title: "Sto Lat, Tato!",
    occasionLabel: "Imieniny · Dla pasjonata motoryzacji",
    subtitle: "Energetyczny utwór o wolności drogi i klasycznych samochodach",
    image: "/images/auto.jpg",
    audioUrl: "/demos/demo-tata.mp3",
    videoUrl: "/demos/demo-tata.mp4",
    durationLabel: "1:56",
    recipientName: "Tata",
    lyricsPreview: [
      "[Refren]",
      "Sto lat, Tato, niech silnik równo gra,",
      "Niech każda trasa w życiu prowadzi w stronę dnia!",
      "Szerokiej drogi zawsze, w baku pełno marzeń miej,",
      "Wszystkiego najlepszego – dziś głośno zaśpiewaj z nami hej!",
      "",
      "[Zwrotka 1]",
      "Klasyczny błękit maski i drogi prosty pas,",
      "Gdy Tata siada za kierownicą, zatrzymuje czas.",
      "Zawsze z dobrą radą, z uśmiechem na sto dwa,",
      "Dziś w dniu Twoich imienin najlepsza nuta gra!",
    ],
  },
  {
    id: "demo-przyjaciel",
    slug: "przyjaciel",
    title: "Sto Lat, Przyjacielu!",
    occasionLabel: "Urodziny · Dla świetnego kumpla",
    subtitle: "Wesoła, energetyczna piosenka z przymrużeniem oka dla najlepszego przyjaciela",
    image: "/images/thumb-przyjaciel.jpg",
    audioUrl: "/demos/demo-przyjaciel.mp3",
    videoUrl: "/demos/demo-przyjaciel.mp4",
    durationLabel: "2:05",
    recipientName: "Przyjaciel",
    lyricsPreview: [
      "[Refren]",
      "Sto lat, Przyjacielu, wznieśmy dzisiaj toast nasz,",
      "Niech najlepsza zabawa trwa przez cały czas!",
      "Zdrowia, szczęścia i przygód, niech się spełnia każdy plan,",
      "Bo z takim przyjacielem świat należy do nas sam!",
      "",
      "[Zwrotka 1]",
      "Tyle wspólnych historii, tyle nieprzespanych chwil,",
      "Zawsze można na Ciebie liczyć, zawsze masz w sobie styl.",
    ],
  },
];

export const AUDIENCE_CARDS = [
  {
    title: "Dla mamy",
    description: "Wzruszająca piosenka pełna ciepła i wdzięczności.",
    image: "/images/mama.jpg",
    alt: "Bukiet różowych róż w złotym świetle",
    icon: "heart",
  },
  {
    title: "Dla taty",
    description: "O jego pasjach, garażu i o tym, że zawsze wie lepiej.",
    image: "/images/tata.jpg",
    alt: "Elegancki granatowy prezent ze wstążką",
    icon: "gift",
  },
  {
    title: "Dla partnera",
    description: "Osobista, wzruszająca niespodzianka — tylko dla Was dwojga.",
    image: "/images/partner.jpg",
    alt: "Świecące złote serce i czerwona wstążka",
    icon: "heart",
  },
  {
    title: "Dla przyjaciela",
    description: "Wesoła piosenka z przymrużeniem oka dla najlepszego kumpla.",
    image: "/images/przyjaciel.jpg",
    alt: "Dwa kufle wznoszone w toaście",
    icon: "users",
  },
  {
    title: "Dla każdego",
    description: "Urodziny, imieniny lub inna wyjątkowa okazja.",
    image: "/images/andrzej.jpg",
    alt: "Podróżnik na górskim szczycie o zachodzie słońca",
    icon: "star",
  },
] as const;

export const FAQ_ITEMS = [
  {
    question: "Jak szybko otrzymam gotową piosenkę?",
    answer:
      "Zwykle w ciągu kilku minut. Realizacja rusza automatycznie zaraz po płatności, a gotową piosenkę z teledyskiem otrzymasz e-mailem — nawet jeśli urodziny są dziś.",
  },
  {
    question: "Czy muszę zakładać konto?",
    answer:
      "Nie. Zamówienie składasz bez rejestracji i logowania — wystarczy adres e-mail, na który wyślemy gotową piosenkę i teledysk.",
  },
  {
    question: "W jakiej formie otrzymam zamówienie?",
    answer:
      "Otrzymasz e-mail z linkiem do strony zamówienia, na której pobierzesz pliki MP3 (audio) i MP4 (wideo Full HD 16:9), oraz link do teledysku na YouTube.",
  },
  {
    question: "Czy mogę udostępnić piosenkę w mediach społecznościowych?",
    answer:
      "Oczywiście — pliki są Twoje do prywatnego użytku. Teledysk publikujemy też na kanale YouTube StoLatCi.pl, a jego krótkie fragmenty mogą pojawić się w naszych rolkach na Instagramie, Facebooku i YouTube Shorts — zawsze tylko z imieniem, bez nazwisk i danych kontaktowych.",
  },
  {
    question: "Czy mogę podać własne sugestie do tekstu?",
    answer:
      "Tak! W formularzu wpiszesz wiek, hobby i pasje solenizanta, wybierzesz charakter piosenki (wesoła, zabawna, wzruszająca lub uroczysta) i podasz dowolną okazję. Piosenka powstaje automatycznie, dlatego nie wprowadzamy poprawek po jej przygotowaniu.",
  },
  {
    question: "Kto tworzy piosenkę?",
    answer:
      "Każda piosenka powstaje specjalnie dla Twojego solenizanta — na podstawie imienia, okazji i Twoich wskazówek. Przy tworzeniu tekstu, muzyki, wokalu i obrazu korzystamy z narzędzi sztucznej inteligencji, dzięki czemu prezent jest gotowy szybko i w przystępnej cenie.",
  },
  {
    question: "Na jakie okazje mogę zamówić piosenkę?",
    answer:
      "Na urodziny, imieniny, rocznicę ślubu, Dzień Mamy, Dzień Taty, podziękowanie, przejście na emeryturę lub dowolną inną okazję.",
  },
] as const;
