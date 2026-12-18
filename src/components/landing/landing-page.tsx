"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppIconMark } from "@/components/brand/app-icon-mark";
import { LandingClientVisual } from "@/components/landing/landing-client-visual";
import { LandingDemoCalculator } from "@/components/landing/landing-demo-calculator";
import { LandingHeroVisual } from "@/components/landing/landing-hero-visual";
import { LandingTelegramVisual } from "@/components/landing/landing-telegram-visual";
import styles from "@/components/landing/landing.module.css";

const TELEGRAM_URL = "https://t.me/pavsem";
const PHONE_DISPLAY = "+7 905 302-44-99";
const PHONE_HREF = "tel:+79053024499";

const FEATURES = [
  {
    title: "Сокращение времени",
    text: "Без CRM вы ищете объявление, сохраняете картинки, отправляете в мессенджеры, считаете в Excel и делаете скриншот расчёта. С ImportCRM достаточно сохранить фото — актуальный расчёт уже привязывается к карточке клиента.",
    beforeAfter: {
      before: [
        "Ищете объявление на площадке",
        "Сохраняете картинки вручную",
        "Пересылаете в мессенджеры",
        "Считаете в Excel",
        "Делаете скриншот расчёта",
      ],
      after: [
        "Сохраняете фото в сделку",
        "Актуальный расчёт уже в карточке",
        "Клиент видит всё в кабинете",
      ],
    },
  },
  {
    title: "Раздел «Клиенты»",
    text: "Весь импорт в одном потоке: от лида до выдачи. Этапы, приоритеты и менеджеры — без таблиц в Excel и без сборки воронок в Битрикс.",
  },
  {
    title: "Калькулятор растаможки",
    text: "Калькулятор растаможки и утильсбора для авто из Китая, Кореи и Киргизии. Встроенный поиск характеристик на базе ИИ — расчёт сразу привязываете к карточке клиента и КП.",
  },
  {
    title: "Каталог новых авто",
    text: "Своя витрина новых машин: фото, комплектации и цена «под ключ». Клиент открывает ссылку и выбирает версию — меняются фото, описание и сумма. Обновили курсы валют — цены в каталоге пересчитались.",
  },
  {
    title: "Кабинет клиента",
    text: "Личный кабинет клиента: прогресс сделки, отслеживание автовоза на карте и выбор доп. услуг — меньше звонков «ну что там?»",
  },
  {
    title: "Telegram и команда",
    text: "Telegram-уведомления клиенту по этапам, отслеживание автовоза и отправка ПТС. Роли сотрудников и несколько компаний на одной CRM для импорта авто.",
  },
] as const;

const STEPS = [
  { n: "01", title: "Создаёте сделку", text: "Клиент, VIN, маршрут и менеджер — в одной карточке." },
  { n: "02", title: "Ведете по этапам", text: "Поиск, оплата, таможня, доставка — раздел «Клиенты» показывает, где машина." },
  { n: "03", title: "Клиент смотрит прогресс", text: "Личный кабинет и сообщения по стадии без ручной переписки." },
  { n: "04", title: "Считаете и закрываете", text: "Расчёт из калькулятора привязываете к клиенту — вместе с расходами и документами." },
] as const;

const AUDIENCE = [
  "Импортёры автомобилей",
  "Таможенные брокеры и агенты",
  "Команды с несколькими менеджерами",
] as const;

const VS_BITRIX = [
  {
    title: "Готовый процесс, а не конструктор",
    text: "В Битрикс месяцами собирают воронки, поля и виджеты. В ImportCRM этапы импорта уже настроены: от лида до выдачи.",
  },
  {
    title: "Всё связанно, а не модулями",
    text: "Калькулятор, каталог новых авто, сделка, кабинет клиента, карта автовоза и Telegram работают вместе. Не нужно докупать приложения и склеивать их интегратором.",
  },
  {
    title: "Подключение за день",
    text: "Даём доступ компании и можно сразу вести сделки. Без внедрения «под ключ» и обучения десятку разделов, которые вам не нужны.",
  },
] as const;

const PRICING_INCLUDES = [
  "Раздел «Клиенты» и роли сотрудников",
  "Калькулятор растаможки с привязкой к клиенту",
  "Каталог новых авто: комплектации и актуализация цен",
  "Личный кабинет и Telegram",
  "Календарь прибытий",
  "Карта автовоза",
  "Расходы и доп. опции по сделке",
  "Сопровождение и ежемесячные обновления. Добавление нового функционала",
] as const;

const TESTIMONIALS = [
  {
    quote:
      "Раньше считали растаможку в таблицах, а сделки — в чатах. Сейчас калькулятор сразу уходит в карточку клиента, менеджеры меньше путаются.",
    name: "Алексей",
    role: "руководитель импортной компании",
  },
  {
    quote:
      "Клиенты сами смотрят, где машина на автовозе, и реже звонят «ну что там». Кабинет и Telegram закрыли половину рутины.",
    name: "Марина",
    role: "менеджер по работе с клиентами",
  },
  {
    quote:
      "Пробовали Битрикс — слишком тяжело под наш процесс. Здесь этапы уже под импорт, подключились за день.",
    name: "Игорь",
    role: "основатель компании по поставкам авто",
  },
] as const;

const FAQ = [
  {
    q: "Для чего нужна ImportCRM?",
    a: "Компаниям, которые импортируют автомобили: чтобы вести сделки, считать растаможку, показывать клиенту прогресс и не держать процесс в Excel, чатах и Битрикс. Одна система — от заявки до выдачи машины.",
  },
  {
    q: "Чем это проще Битрикса?",
    a: "Битрикс — конструктор: его собирают под вас, часто долго и дорого. ImportCRM сразу заточена под импорт авто. Раздел «Клиенты», калькулятор, каталог новых авто, кабинет, карта и уведомления уже связаны — без модулей и интегратора.",
  },
  {
    q: "Как работает калькулятор?",
    a: "Калькулятор растаможки считает пошлину, утильсбор, сбор, акциз и НДС для Китая, Кореи и Киргизии — для физлица и юрлица, бензин, дизель и электро. Расчёт сохраняете в сделку и отдаёте клиенту как коммерческое предложение. На лендинге — расширенное демо; в CRM ещё актуальные курсы, шаблоны, каталог новых авто и поиск авто.",
  },
  {
    q: "Что такое каталог новых авто?",
    a: "Витрина ваших новых машин: фото, описание, комплектации и цена «под ключ». Клиенту отправляете ссылку — он выбирает комплектацию, и на странице меняются фото, описание и сумма. Обновили курсы в каталоге — цены пересчитаются у всех авто с расчётом, ссылка остаётся той же.",
  },
  {
    q: "Что за календарь?",
    a: "На дашборде — календарь: даты таможни и ожидаемое прибытие авто на одном экране. Администратор может выгрузить даты таможни в Google Календарь вместе с напоминаниями менеджерам.",
  },
  {
    q: "Как устроена карта с автовозом?",
    a: "Во вкладке «Доставка» отмечаете точки маршрута и город назначения — на карте, с датами и фото. Клиент видит тот же маршрут в личном кабинете и может получать уведомления в Telegram, когда появляется новая точка.",
  },
  {
    q: "Зачем вкладка «Расходы»?",
    a: "Это внутренний учёт затрат по конкретной сделке: строки с описанием и суммой, внизу — итог. Так команда видит маржу. Не путать с калькулятором растаможки — там считается смета клиенту.",
  },
  {
    q: "Что такое доп. опции?",
    a: "Дополнительные услуги: антикор, плёнка, диагностика и другие позиции вашей компании. Клиент отмечает нужное в кабинете, менеджер сразу видит выбор в карточке сделки.",
  },
  {
    q: "Сколько стоит и что входит?",
    a: "Два варианта: подписка 10 000 ₽ в месяц за компанию или разовая покупка 100 000 ₽. В обоих случаях — весь функционал, без доплат за модули. Первые 30 дней — бесплатно: напишите в Telegram или позвоните, подключим доступ.",
  },
] as const;

function useInView<T extends HTMLElement>(margin = "0px 0px -8% 0px") {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin, threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [margin]);

  return { ref, visible };
}

function Reveal({
  children,
  className = "",
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const { ref, visible } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`${styles.reveal} ${visible ? styles.revealIn : ""} ${className}`}
      style={{ transitionDelay: visible ? `${delayMs}ms` : undefined }}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  return (
    <div className={styles.landingRoot}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: FAQ.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "ImportCRM",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web",
            description:
              "CRM для импорта автомобилей с калькулятором растаможки, каталогом новых авто, разделом «Клиенты», кабинетом клиента и отслеживанием автовоза.",
            offers: [
              {
                "@type": "Offer",
                price: "10000",
                priceCurrency: "RUB",
                description: "Подписка за компанию в месяц, 30 дней бесплатно",
              },
              {
                "@type": "Offer",
                price: "100000",
                priceCurrency: "RUB",
                description: "Разовая покупка за компанию",
              },
            ],
            featureList: [
              "Калькулятор растаможки и утильсбора",
              "Каталог новых авто с комплектациями",
              "Раздел «Клиенты» — сделки по этапам",
              "Личный кабинет клиента",
              "Отслеживание автовоза на карте",
              "Telegram-уведомления",
              "Календарь таможни и прибытия",
            ],
            url: "https://importcrm.ru/landing",
          }),
        }}
      />
      <header className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/landing" className="flex items-center gap-3 no-underline">
          <AppIconMark size={36} />
          <span
            className={`${styles.fontDisplay} text-lg font-semibold tracking-tight text-[var(--landing-ink)] sm:text-xl`}
          >
            ImportCRM
          </span>
        </Link>
        <nav className="flex items-center gap-4 sm:gap-6">
          <a
            href="#pricing"
            className="text-sm font-medium text-[var(--landing-ink)] underline-offset-4 hover:text-[var(--landing-brand-deep)] hover:underline"
          >
            Цены
          </a>
          <Link
            href="/login"
            className="text-sm font-medium text-[var(--landing-ink)] underline-offset-4 hover:text-[var(--landing-brand-deep)] hover:underline"
          >
            Войти
          </Link>
        </nav>
      </header>

      <section className="relative overflow-hidden">
        <div className="relative z-10 mx-auto max-w-6xl px-5 pb-8 pt-6 sm:px-8 sm:pb-10 sm:pt-10">
          <p
            className={`${styles.heroAnim} ${styles.fontDisplay} text-[clamp(2.75rem,9vw,5.5rem)] font-semibold leading-[0.95] tracking-tight text-[var(--landing-ink)]`}
          >
            ImportCRM
          </p>
          <p
            className={`${styles.heroAnim} ${styles.heroAnimD1} mt-3 max-w-xl text-base text-[var(--landing-muted)] sm:text-lg`}
          >
            CRM для импорта автомобилей из Китая, Кореи и Киргизии
          </p>
          <h1
            className={`${styles.heroAnim} ${styles.heroAnimD2} ${styles.fontDisplay} mt-8 max-w-2xl text-[clamp(1.65rem,4.2vw,2.75rem)] font-semibold leading-[1.15] tracking-tight`}
          >
            Не конструктор вроде Битрикс — готовый процесс импорта
          </h1>
          <p
            className={`${styles.heroAnim} ${styles.heroAnimD3} mt-4 max-w-lg text-base leading-relaxed text-[var(--landing-muted)] sm:text-lg`}
          >
            Раздел «Клиенты», калькулятор растаможки, каталог новых авто, кабинет клиента и карта
            автовоза — уже внутри. Первые 30 дней бесплатно.
          </p>
          <div
            className={`${styles.heroAnim} ${styles.heroAnimD4} mt-8 flex flex-wrap items-center gap-3 sm:gap-4`}
          >
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center bg-[var(--landing-brand)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--landing-brand-deep)]"
            >
              Попробовать 30 дней бесплатно
            </a>
            <a
              href={PHONE_HREF}
              className="inline-flex h-11 items-center justify-center border border-[var(--landing-ink)]/20 bg-white/70 px-5 text-sm font-semibold text-[var(--landing-ink)] backdrop-blur-sm transition-colors hover:border-[var(--landing-brand)] hover:text-[var(--landing-brand-deep)]"
            >
              {PHONE_DISPLAY}
            </a>
          </div>
        </div>

        <div className={`${styles.heroAnim} ${styles.heroAnimD4} relative w-full`}>
          <LandingHeroVisual />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
            Что умеет ImportCRM
          </h2>
          <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
            Всё, что нужно компании для импорта — без зоопарка чатов, таблиц и модулей.
          </p>
        </Reveal>
        <div className="mt-14 space-y-0 divide-y divide-[var(--landing-line)] border-y border-[var(--landing-line)]">
          {FEATURES.map((feature, i) => (
            <Reveal key={feature.title} delayMs={i * 70}>
              <div className="grid gap-3 py-8 sm:grid-cols-[minmax(0,0.4fr)_minmax(0,0.6fr)] sm:gap-10 sm:py-10">
                <h3 className={`${styles.fontDisplay} text-xl font-semibold tracking-tight sm:text-2xl`}>
                  {feature.title}
                </h3>
                <div className="sm:pt-1">
                  {"beforeAfter" in feature && feature.beforeAfter ? (
                    <div className="grid gap-6 sm:grid-cols-2 sm:gap-8">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--landing-muted)]">
                          Было
                        </p>
                        <ul className="mt-3 space-y-2.5">
                          {feature.beforeAfter.before.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2.5 text-sm leading-snug text-[var(--landing-muted)] sm:text-base"
                            >
                              <span
                                className="mt-2 h-1.5 w-1.5 shrink-0 bg-[var(--landing-muted)]/50"
                                aria-hidden
                              />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--landing-brand-deep)]">
                          Стало
                        </p>
                        <ul className="mt-3 space-y-2.5">
                          {feature.beforeAfter.after.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2.5 text-sm leading-snug text-[var(--landing-ink)] sm:text-base"
                            >
                              <span
                                className="mt-2 h-1.5 w-1.5 shrink-0 bg-[var(--landing-brand)]"
                                aria-hidden
                              />
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <p className="text-base leading-relaxed text-[var(--landing-muted)]">
                      {feature.text}
                    </p>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="border-y border-[var(--landing-line)] bg-[var(--landing-wash)]/60">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
          <Reveal>
            <div className="overflow-hidden border border-[var(--landing-line)] bg-white shadow-[0_20px_60px_rgba(22,24,29,0.08)]">
              <Image
                src="/landing/features-overview.png"
                alt="ImportCRM — CRM для импорта авто: раздел Клиенты, калькулятор растаможки, каталог новых авто, КП, поиск с ИИ, кабинет клиента, автовоз и Telegram"
                width={1920}
                height={1080}
                className="h-auto w-full"
                sizes="(max-width: 1152px) 100vw, 1152px"
                priority={false}
              />
            </div>
          </Reveal>
        </div>
      </section>

      <section id="calculator" className="border-y border-[var(--landing-line)] bg-white/50">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <Reveal>
            <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
              Калькулятор растаможки онлайн
            </h2>
            <p className="mt-3 max-w-2xl text-[var(--landing-muted)]">
              Посчитайте растаможку авто из Китая, Кореи или Киргизии: пошлина, утильсбор, НДС и
              типовые расходы. В CRM — актуальные курсы, поиск характеристик и сохранение сметы в
              сделку клиента.
            </p>
          </Reveal>
          <Reveal delayMs={80}>
            <div className="mt-10">
              <LandingDemoCalculator />
            </div>
          </Reveal>
          <div className="mt-12 space-y-0 divide-y divide-[var(--landing-line)] border-y border-[var(--landing-line)]">
            <Reveal>
              <div className="grid gap-3 py-8 sm:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] sm:gap-10 sm:py-10">
                <h3 className={`${styles.fontDisplay} text-xl font-semibold tracking-tight sm:text-2xl`}>
                  Разные страны
                </h3>
                <p className="text-base leading-relaxed text-[var(--landing-muted)] sm:pt-1">
                  Считайте автомобили из <strong className="font-semibold text-[var(--landing-ink)]">Китая</strong>,{" "}
                  <strong className="font-semibold text-[var(--landing-ink)]">Кореи</strong> и{" "}
                  <strong className="font-semibold text-[var(--landing-ink)]">Киргизии</strong> — с учётом
                  пошлин, утильсбора и расходов по выбранной стране.
                </p>
              </div>
            </Reveal>
            <Reveal delayMs={70}>
              <div className="grid gap-3 py-8 sm:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] sm:gap-10 sm:py-10">
                <h3 className={`${styles.fontDisplay} text-xl font-semibold tracking-tight sm:text-2xl`}>
                  Привязка к клиенту
                </h3>
                <p className="text-base leading-relaxed text-[var(--landing-muted)] sm:pt-1">
                  Готовый расчёт сохраняете в карточку сделки: клиент и менеджер видят одну и ту же
                  смету, без пересылки скринов в мессенджерах.
                </p>
              </div>
            </Reveal>
            <Reveal delayMs={140}>
              <div className="grid gap-3 py-8 sm:grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] sm:gap-10 sm:py-10">
                <h3 className={`${styles.fontDisplay} text-xl font-semibold tracking-tight sm:text-2xl`}>
                  Поиск в калькуляторе
                </h3>
                <p className="text-base leading-relaxed text-[var(--landing-muted)] sm:pt-1">
                  Встроенный быстрый поиск на базе искусственного интеллекта подтягивает информацию
                  про авто прямо из калькулятора — характеристики и ориентиры для расчёта утильсбора и
                  пошлин.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="catalog" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
            Каталог новых автомобилей
          </h2>
          <p className="mt-3 max-w-2xl text-[var(--landing-muted)]">
            Соберите витрину и отправьте клиенту ссылку. Он сам выбирает комплектацию, а вы
            актуализируете цены по курсу — без новых скринов и переписок.
          </p>
        </Reveal>
        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          <Reveal delayMs={80}>
            <h3 className={`${styles.fontDisplay} text-lg font-semibold tracking-tight`}>
              Комплектации
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">
              У каждой версии свои фото, описание и цена «под ключ». Клиент нажимает комплектацию —
              на странице меняются снимок, текст и сумма.
            </p>
          </Reveal>
          <Reveal delayMs={140}>
            <h3 className={`${styles.fontDisplay} text-lg font-semibold tracking-tight`}>
              Актуализация цен
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">
              Обновили курсы валют — итог пересчитается у всех авто, у которых уже есть расчёт.
              Ссылка клиенту та же: он увидит новую сумму.
            </p>
          </Reveal>
          <Reveal delayMs={200}>
            <h3 className={`${styles.fontDisplay} text-lg font-semibold tracking-tight`}>
              Ссылка клиенту
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">
              Страница открывается без входа в CRM. Можно показать не все комплектации, а только
              выбранные — другому клиенту отправить другой набор.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
            Личный кабинет клиента
          </h2>
          <p className="mt-3 max-w-2xl text-[var(--landing-muted)]">
            Клиент заходит в свой кабинет и сам видит прогресс сделки: где машина на автовозе и какие
            доп. услуги он выбрал.
          </p>
        </Reveal>
        <Reveal delayMs={100}>
          <div className="mt-10">
            <LandingClientVisual />
          </div>
        </Reveal>
        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          <Reveal delayMs={120}>
            <h3 className={`${styles.fontDisplay} text-lg font-semibold tracking-tight`}>
              Отслеживание автовоза
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">
              На вкладке «Доставка» — карта маршрута и города по пути. Клиент видит точки и дату
              назначения, без звонков менеджеру.
            </p>
          </Reveal>
          <Reveal delayMs={180}>
            <h3 className={`${styles.fontDisplay} text-lg font-semibold tracking-tight`}>
              Выбор доп. услуг
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">
              Антикор, плёнка, диагностика и другое — клиент отмечает нужное галочками. Выбор сразу
              виден в карточке сделки у вашей команды.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="border-y border-[var(--landing-line)] bg-[var(--landing-wash)]/80">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.55fr)_minmax(0,0.45fr)] lg:gap-16">
            <div>
              <Reveal>
                <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
                  Telegram и команда
                </h2>
                <p className="mt-3 text-[var(--landing-muted)]">
                  Уведомления в Telegram клиенту о всех этапах сделки, отслеживание автовоза и
                  отправка готового ПТС лично клиенту. Роли сотрудников и несколько компаний — на
                  одной платформе.
                </p>
              </Reveal>
            </div>
            <Reveal delayMs={100}>
              <LandingTelegramVisual />
            </Reveal>
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--landing-line)] bg-[var(--landing-surface)]/80">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <Reveal>
            <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
              Как это работает
            </h2>
            <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
              Четыре шага от первой заявки до закрытой сделки.
            </p>
          </Reveal>
          <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
            {STEPS.map((step, i) => (
              <Reveal key={step.n} delayMs={i * 80}>
                <li className="list-none">
                  <p
                    className={`${styles.fontDisplay} text-sm font-semibold tracking-widest text-[var(--landing-brand)]`}
                  >
                    {step.n}
                  </p>
                  <h3 className={`${styles.fontDisplay} mt-3 text-lg font-semibold tracking-tight`}>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--landing-muted)]">{step.text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
            Для кого
          </h2>
          <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
            Если вы возите машины и ведёте клиентов — ImportCRM собирает процесс в одном месте.
          </p>
        </Reveal>
        <ul className="mt-12 space-y-5">
          {AUDIENCE.map((item, i) => (
            <Reveal key={item} delayMs={i * 60}>
              <li className="flex items-baseline gap-4 border-b border-[var(--landing-line)] pb-5 text-xl font-medium tracking-tight sm:text-2xl">
                <span className="mt-2 h-2 w-2 shrink-0 bg-[var(--landing-brand)]" aria-hidden />
                {item}
              </li>
            </Reveal>
          ))}
        </ul>
      </section>

      <section className="border-y border-[var(--landing-line)] bg-white/50">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <Reveal>
            <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
              Проще Битрикса. Заточено под импорт
            </h2>
            <p className="mt-3 max-w-2xl text-[var(--landing-muted)]">
              Не платформа «на все случаи», а рабочий контур компании, которая возит автомобили.
            </p>
          </Reveal>
          <div className="mt-14 space-y-0 divide-y divide-[var(--landing-line)] border-y border-[var(--landing-line)]">
            {VS_BITRIX.map((item, i) => (
              <Reveal key={item.title} delayMs={i * 70}>
                <div className="grid gap-3 py-8 sm:grid-cols-[minmax(0,0.4fr)_minmax(0,0.6fr)] sm:gap-10 sm:py-10">
                  <h3 className={`${styles.fontDisplay} text-xl font-semibold tracking-tight sm:text-2xl`}>
                    {item.title}
                  </h3>
                  <p className="text-base leading-relaxed text-[var(--landing-muted)] sm:pt-1">
                    {item.text}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="reviews" className="border-y border-[var(--landing-line)] bg-[var(--landing-wash)]/50">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <Reveal>
            <p
              className={`${styles.fontDisplay} text-[clamp(3.5rem,12vw,6.5rem)] font-semibold leading-none tracking-tight text-[var(--landing-ink)]`}
            >
              15+
            </p>
            <h2 className={`${styles.fontDisplay} mt-4 text-3xl font-semibold tracking-tight sm:text-4xl`}>
              компаний уже работают в ImportCRM
            </h2>
            <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
              Импортёры и команды менеджеров ведут сделки, считают растаможку и показывают клиентам
              прогресс — без Excel и сборки Битрикс.
            </p>
          </Reveal>
          <div className="mt-14 space-y-0 divide-y divide-[var(--landing-line)] border-y border-[var(--landing-line)]">
            {TESTIMONIALS.map((item, i) => (
              <Reveal key={item.name} delayMs={i * 70}>
                <figure className="grid gap-4 py-8 sm:grid-cols-[minmax(0,0.62fr)_minmax(0,0.38fr)] sm:gap-10 sm:py-10">
                  <blockquote className="text-lg leading-relaxed text-[var(--landing-ink)] sm:text-xl">
                    «{item.quote}»
                  </blockquote>
                  <figcaption className="sm:pt-1">
                    <p className={`${styles.fontDisplay} text-base font-semibold tracking-tight`}>
                      {item.name}
                    </p>
                    <p className="mt-1 text-sm text-[var(--landing-muted)]">{item.role}</p>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal>
          <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
            Два варианта. Весь функционал
          </h2>
          <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
            Без модулей, пакетов и скрытых доплат. Сначала 30 дней бесплатно, потом — подписка или
            разовая покупка.
          </p>
        </Reveal>
        <div className="mt-12 grid gap-0 border-y border-[var(--landing-line)] lg:grid-cols-2">
          <Reveal delayMs={60}>
            <div className="relative border-b border-[var(--landing-line)] bg-[var(--landing-surface)] py-10 lg:border-b-0 lg:border-r lg:pr-10 lg:py-12">
              <div
                className="absolute inset-y-0 left-0 w-1 bg-[var(--landing-brand)] lg:w-1.5"
                aria-hidden
              />
              <div className="flex flex-wrap items-center gap-2 pl-4 lg:pl-5">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--landing-brand-deep)]">
                  Подписка
                </p>
                <span className="rounded-sm bg-[var(--landing-brand)] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                  Выгодно
                </span>
              </div>
              <div className="pl-4 lg:pl-5">
                <p
                  className={`${styles.fontDisplay} mt-4 text-[clamp(2.25rem,6vw,3.5rem)] font-semibold leading-none tracking-tight`}
                >
                  10 000 ₽
                </p>
                <p className="mt-3 text-lg text-[var(--landing-muted)]">в месяц за компанию</p>
                <p className="mt-2 text-sm font-medium text-[var(--landing-brand-deep)]">
                  30 дней бесплатно
                </p>
                <ul className="mt-8 space-y-3">
                  {PRICING_INCLUDES.map((item) => (
                    <li key={item} className="flex items-baseline gap-3 text-base text-[var(--landing-ink)]">
                      <span className="h-1.5 w-1.5 shrink-0 bg-[var(--landing-brand)]" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
                <a
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-10 inline-flex h-11 items-center justify-center bg-[var(--landing-brand)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--landing-brand-deep)]"
                >
                  Подключить пробный период
                </a>
              </div>
            </div>
          </Reveal>
          <Reveal delayMs={120}>
            <div className="py-10 lg:pl-10 lg:py-12">
              <p className="text-sm font-semibold uppercase tracking-wide text-[var(--landing-muted)]">
                Разовая покупка
              </p>
              <p
                className={`${styles.fontDisplay} mt-4 text-[clamp(2.25rem,6vw,3.5rem)] font-semibold leading-none tracking-tight text-[var(--landing-ink)]`}
              >
                100 000 ₽
              </p>
              <p className="mt-3 text-lg text-[var(--landing-muted)]">один раз за компанию</p>
              <p className="mt-2 text-sm font-medium text-[var(--landing-muted)]">
                Без ежемесячных платежей
              </p>
              <ul className="mt-8 space-y-3">
                {PRICING_INCLUDES.map((item) => (
                  <li
                    key={`once-${item}`}
                    className="flex items-baseline gap-3 text-base text-[var(--landing-ink)]"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 bg-[var(--landing-muted)]/40" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-10 inline-flex h-11 items-center justify-center border border-[var(--landing-ink)]/30 px-5 text-sm font-semibold text-[var(--landing-ink)] transition-colors hover:border-[var(--landing-ink)] hover:bg-[var(--landing-ink)] hover:text-white"
              >
                Купить разово
              </a>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="faq" className="border-y border-[var(--landing-line)] bg-[var(--landing-wash)]/60">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <Reveal>
            <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
              Частые вопросы
            </h2>
            <p className="mt-3 max-w-xl text-[var(--landing-muted)]">
              Коротко про продукт — без презентации на час.
            </p>
          </Reveal>
          <div className="mt-10 border-y border-[var(--landing-line)]">
            {FAQ.map((item, i) => (
              <Reveal key={item.q} delayMs={i * 40}>
                <details className="border-b border-[var(--landing-line)] last:border-b-0">
                  <summary className={styles.faqSummary}>
                    <span className={`${styles.fontDisplay} text-lg font-semibold tracking-tight sm:text-xl`}>
                      {item.q}
                    </span>
                    <span className={styles.faqMark} aria-hidden>
                      +
                    </span>
                  </summary>
                  <p className="max-w-3xl pb-6 text-base leading-relaxed text-[var(--landing-muted)]">
                    {item.a}
                  </p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[var(--landing-line)] bg-[var(--landing-ink)] text-white">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <Reveal>
            <h2 className={`${styles.fontDisplay} text-3xl font-semibold tracking-tight sm:text-4xl`}>
              30 дней бесплатно — посмотрите сами
            </h2>
            <p className="mt-4 max-w-lg text-base text-white/70">
              Подключим вашу компанию и дадим полный доступ на месяц без оплаты. Напишите в Telegram
              или позвоните.
            </p>
            <div className="mt-8 flex flex-wrap gap-3 sm:gap-4">
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center bg-[var(--landing-brand)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--landing-brand-deep)]"
              >
                @pavsem в Telegram
              </a>
              <a
                href={PHONE_HREF}
                className="inline-flex h-11 items-center justify-center border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:border-white/60"
              >
                {PHONE_DISPLAY}
              </a>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="border-t border-[var(--landing-line)] bg-[var(--landing-wash)]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-[var(--landing-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className={`${styles.fontDisplay} font-medium text-[var(--landing-ink)]`}>ImportCRM</p>
          <p>CRM для импорта авто · каталог новых машин · калькулятор растаможки · кабинет клиента</p>
          <Link href="/login" className="hover:text-[var(--landing-brand-deep)] hover:underline">
            Вход в систему
          </Link>
        </div>
      </footer>
    </div>
  );
}
