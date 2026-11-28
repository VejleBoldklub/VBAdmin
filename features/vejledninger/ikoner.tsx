import {
  IconAlertOctagon,
  IconAlertTriangle,
  IconBallFootball,
  IconBuildingStadium,
  IconBus,
  IconCalendar,
  IconCalendarEvent,
  IconCalendarPlus,
  IconCalendarX,
  IconCash,
  IconCircleCheck,
  IconCircleX,
  IconClipboardCheck,
  IconClock,
  IconCoin,
  IconCreditCard,
  IconDeviceMobile,
  IconExternalLink,
  IconFileText,
  IconFlag,
  IconForms,
  IconHelpCircle,
  IconHome,
  IconInfoCircle,
  IconKey,
  IconListDetails,
  IconLock,
  IconLogin,
  IconMail,
  IconMapPin,
  IconMessageCircle,
  IconPhone,
  IconPhoto,
  IconReceipt,
  IconRoute,
  IconSchool,
  IconSearch,
  IconSettings,
  IconShield,
  IconShirtSport,
  IconTrophy,
  IconUserCheck,
  IconUsers,
  type Icon,
} from "@tabler/icons-react";

// De Tabler-ikoner, en vejledning eller et trin kan vælge.
//
// Listen er med vilje lukket. Hentede siden ikonet ud fra et vilkårligt navn,
// kom alle Tablers flere tusinde ikoner med i browserbundtet. Skal der bruges et
// nyt, tilføjes det her — navnet er Tablers eget, fx "calendar-plus".
export const IKONER: Record<string, Icon> = {
  "alert-octagon": IconAlertOctagon,
  "alert-triangle": IconAlertTriangle,
  "ball-football": IconBallFootball,
  "building-stadium": IconBuildingStadium,
  bus: IconBus,
  calendar: IconCalendar,
  "calendar-event": IconCalendarEvent,
  "calendar-plus": IconCalendarPlus,
  "calendar-x": IconCalendarX,
  cash: IconCash,
  "circle-check": IconCircleCheck,
  "circle-x": IconCircleX,
  "clipboard-check": IconClipboardCheck,
  clock: IconClock,
  coin: IconCoin,
  "credit-card": IconCreditCard,
  "device-mobile": IconDeviceMobile,
  "external-link": IconExternalLink,
  "file-text": IconFileText,
  flag: IconFlag,
  forms: IconForms,
  "help-circle": IconHelpCircle,
  home: IconHome,
  "info-circle": IconInfoCircle,
  key: IconKey,
  "list-details": IconListDetails,
  lock: IconLock,
  login: IconLogin,
  mail: IconMail,
  "map-pin": IconMapPin,
  "message-circle": IconMessageCircle,
  phone: IconPhone,
  photo: IconPhoto,
  receipt: IconReceipt,
  route: IconRoute,
  school: IconSchool,
  search: IconSearch,
  settings: IconSettings,
  shield: IconShield,
  "shirt-sport": IconShirtSport,
  trophy: IconTrophy,
  "user-check": IconUserCheck,
  users: IconUsers,
};

export const IKON_NAVNE = Object.keys(IKONER).sort();

export function erIkon(navn: unknown): navn is string {
  return typeof navn === "string" && Object.hasOwn(IKONER, navn);
}

// Et ukendt navn — fx et ikon, der er fjernet fra listen siden — giver
// reserven frem for ingenting.
export function GuideIkon({
  navn,
  reserve = "route",
  className,
  stroke = 1.8,
}: {
  navn: string | null | undefined;
  reserve?: string;
  className?: string;
  stroke?: number;
}) {
  const Komponent = (navn && IKONER[navn]) || IKONER[reserve] || IconRoute;
  return <Komponent aria-hidden="true" className={className} stroke={stroke} />;
}

// Ikonet, et trin får, når der ikke er valgt et. Ét sted, så kortet,
// diagrammet og editoren viser det samme.
export function standardIkon(
  type: "step" | "question" | "input" | "send-anmodning" | "end",
  farve: string
): string {
  switch (type) {
    case "question":
      return "help-circle";
    case "input":
      return "forms";
    case "send-anmodning":
      return "mail";
    case "end":
      return farve === "green" ? "circle-check" : "alert-triangle";
    default:
      return "clipboard-check";
  }
}
