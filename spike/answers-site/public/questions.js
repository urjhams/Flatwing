// The fixed questions and their fixed answer codes, with German labels. The page, the
// bridge and the Pages Functions all import this file. It touches no page.
export const QUESTIONS = {
  pets: ["Sind Haustiere erlaubt?", { yes: "Ja", no: "Nein", ask: "Auf Anfrage", cats_only: "Nur Katzen" }],
  viewings: ["Besichtigungen", { open: "Offene Termine", by_appointment: "Nach Absprache", paused: "Pausiert", closed: "Keine mehr" }],
  free_from: ["Frei ab", { now: "Sofort", next_month: "Nächsten Monat", in_2_months: "In 2 Monaten", later: "Später" }],
  bedroom_side: ["Schlafzimmer zur", { street: "Straße", courtyard: "Hofseite", garden: "Gartenseite", mixed: "Gemischt" }],
  floor: ["Etage", { ground: "Erdgeschoss", "1": "1", "2": "2", "3": "3", "4": "4", "5_plus": "5 oder höher" }],
  kitchen: ["Einbauküche", { fitted: "Ja", partly: "Teilweise", none: "Nein" }],
  heating: ["Heizung", { district: "Fernwärme", gas: "Gas", electric: "Strom", heat_pump: "Wärmepumpe", oil: "Öl", other: "Andere" }],
  still_free: ["Noch frei?", { yes: "Ja", no: "Nein", reserved: "Reserviert" }],
};
export const CONSENT_VERSION = "1";
export const CONSENT_TEXT = "Ich bin einverstanden: Wer meine Anzeige liest, darf diese Antworten 30 Tage lang sehen. Gespeichert werden nur die Anzeigennummer, die angetippten Antworten, die Version und Zeit dieser Zustimmung und das Enddatum. Kein Name, keine Adresse, keine E-Mail, nicht, wer gelesen hat. Über den privaten Link kann ich die Karte jederzeit löschen und dann neu anlegen.";
