/** Change log words: what kind of record, what happened, and field names. Used on /aendringslog and in exports. */
export const audit = {
  table: {
    organizations: "Kunde", contacts: "Kontaktperson", interactions: "Interaktion", planned_visits: "Planlagt besøg",
    sales_cases: "Salgssag", documents: "Dokument", tasks: "Påmindelse", settings: "Indstillinger", app_users: "Bruger", import_batches: "Import",
  } as Record<string, string>,
  action: {
    insert: "Oprettet", update: "Ændret", soft_delete: "Slettet (papirkurv)", restore: "Gendannet", hard_delete: "Slettet endeligt",
    export: "Eksporteret", anonymize: "Anonymiseret", import_rollback: "Import rullet tilbage",
  } as Record<string, string>,
  /** Names for the fields people change most. Other fields keep their technical name. */
  field: {
    name: "Navn", customer_number: "Kundenummer", bc_customer_no: "BC-kundenummer", registration_number: "CVR / reg.nr.",
    customer_class: "Kundeklasse", status: "Status", account_manager_id: "Kundeansvarlig", parent_organization_id: "Moderselskab",
    street: "Adresse", postal_code: "Postnr.", city: "By", country: "Land", market: "Marked / region", industry: "Branche",
    main_phone: "Hovedtelefon", general_email: "Generel e-mail", website: "Website", key_info: "Vigtig info og aftaler",
    visit_policy: "Faste besøg", visit_exemption_reason: "Grund til ingen faste besøg", annual_potential_amount: "Årligt potentiale",
    annual_potential_currency: "Valuta (potentiale)", annual_potential_m3: "Potentiale m³", lead_source: "Kilde", wood_species: "Træsorter",
    full_name: "Navn", title: "Titel", department: "Afdeling", email: "E-mail", phone: "Telefon", mobile: "Mobil", notes: "Noter",
    is_primary: "Primær kontakt", has_left: "Stoppet", buying_role: "Rolle i købet",
    type: "Type", occurred_on: "Dato", subject: "Emne", summary: "Referat", owner_id: "Ansvarlig",
    planned_on: "Planlagt dato", responsible_id: "Ansvarlig", note: "Note", due_on: "Dato", due_time: "Tidspunkt", completed_at: "Udført",
    stage: "Fase", outcome: "Udfald", outcome_reason: "Begrundelse", amount: "Beløb", final_amount: "Endeligt beløb", currency: "Valuta",
    quote_date: "Tilbudsdato", expected_close_date: "Forventet lukket", closed_on: "Lukket", contact_id: "Kontaktperson",
    file_name: "Filnavn", category: "Kategori", deleted_at: "Slettet",
  } as Record<string, string>,
  page: {
    eyebrow: "Administration",
    title: "Ændringslog",
    intro: (months: number) =>
      `Alle oprettelser, ændringer, sletninger og eksporter registreres automatisk. Poster ældre end ${months} måneder slettes ved den natlige oprydning. Viser de seneste 300.`,
    type: "Type",
    all: "Alle",
    filter: "Filtrér",
    reset: "Nulstil",
    time: "Tidspunkt",
    user: "Bruger",
    action: "Handling",
    fields: "Felter",
    open: "åbn",
    history: "historik",
  },
  trash: {
    title: "Papirkurv",
    intro: (days: number) =>
      `Slettede poster ligger her i ${days} dage og fjernes derefter endeligt ved den natlige oprydning. Kun administratoren kan se papirkurven og gendanne.`,
    empty: "Papirkurven er tom",
    caption: "Slettede poster",
    name: "Navn",
    deleted: "Slettet",
    deletedBy: "Slettet af",
    restore: "Gendan",
    customer: "kunde",
    restoreFailed: "Kunne ikke gendanne.",
    restored: "Gendannet.",
  },
  redacted: "Persondata fjernet",
};
