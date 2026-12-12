import { inArray } from "drizzle-orm";
import { db } from "./index";
import {
  invoices,
  insuranceCommissions,
  insuranceCoverages,
  insurancePolicies,
  insuranceProviders,
  invoiceCollections,
  invoiceSettlements,
  medicalCertificates,
  medicalDocuments,
  medicalRecords,
  services,
  serviceProviders,
  serviceTypes,
} from "./schemas";

const now = new Date();
const at = (daysAgo: number, hour = 10) => {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date;
};

function getValue<K, T>(map: Map<K, T>, key: K, label: string): T {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Missing ${label}: ${key}`);
  return value;
}

function getId(map: Map<string, number>, key: string, label: string) {
  return getValue(map, key, label);
}

function annualReference(date: Date, sequence: number, digits: number) {
  return Number(
    `${String(date.getFullYear()).slice(-2)}${String(date.getMonth() + 1).padStart(2, "0")}${String(sequence).padStart(digits, "0")}`,
  );
}

function medicalRecordReference(date: Date, sequence = 1) {
  return Number(
    `${String(date.getFullYear()).slice(-2)}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}${String(sequence).padStart(2, "0")}`,
  );
}

function roundAmount(amount: number) {
  return Math.round(amount * 100) / 100;
}

const counts = db.transaction((tx) => {
  tx.delete(services).run();
  tx.delete(medicalDocuments).run();
  tx.delete(medicalCertificates).run();
  tx.delete(invoices).run();
  tx.delete(invoiceSettlements).run();
  tx.delete(invoiceCollections).run();
  tx.delete(medicalRecords).run();
  tx.delete(insuranceCoverages).run();
  tx.delete(insurancePolicies).run();
  tx.delete(insuranceCommissions).run();
  tx.delete(serviceProviders).run();
  tx.delete(serviceTypes).run();
  tx.delete(insuranceProviders).run();

  const insuranceProviderSeeds = [
    { label: "Atlas Protection", phone: "+212 522 40 10 01", email: "sinistres@atlas-protection.example.test" },
    { label: "Rif Assurance", phone: "+212 539 70 20 02", email: "dossiers@rif-assurance.example.test" },
    { label: "Al Amal Mutuelle", phone: "+212 537 60 30 03", email: "gestion@amal-mutuelle.example.test" },
    { label: "Sahara Prévoyance", phone: "+212 524 80 40 04", email: "sinistres@sahara-prevoyance.example.test" },
    { label: "Maghreb Sécurité", phone: "+212 537 50 50 05", email: "assistance@maghreb-securite.example.test" },
    { label: "Tadla Assurance", phone: "+212 523 40 60 06", email: "gestion@tadla-assurance.example.test" },
  ];
  const providerIds = new Map(
    tx.insert(insuranceProviders).values(insuranceProviderSeeds).returning().all()
      .map(({ id, label }) => [label, id] as const),
  );

  const commissionRates = [
    { recordType: "AT" as const, amount: 25 },
    { recordType: "MD" as const, amount: 20 },
    { recordType: "VP" as const, amount: 15 },
    { recordType: "SS" as const, amount: 30 },
    { recordType: "MP" as const, amount: 25 },
  ];
  tx.insert(insuranceCommissions).values(
    insuranceProviderSeeds.flatMap((provider, providerIndex) =>
      commissionRates.map(({ recordType, amount }) => ({
        providerId: getId(providerIds, provider.label, "compagnie d'assurance"),
        recordType,
        commission: amount + providerIndex * 2,
      })),
    ),
  ).run();

  const policySeeds = [
    { policyNumber: "AP-2026-00001", clientCompany: "Transports Sidi Maarouf", clientActivity: "Transport et logistique", clientAddress: "18, boulevard Zerktouni", clientCity: "Casablanca", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 12, provider: "Atlas Protection" },
    { policyNumber: "AP-2026-00002", clientCompany: "Bâtiments Casa Atlas", clientActivity: "Construction et travaux publics", clientAddress: "42, rue Ibnou Sina", clientCity: "Casablanca", type: "NMT" as const, status: "VLD" as const, statusDaysAgo: 18, provider: "Atlas Protection", coveredEmployees: ["Hicham Benali", "Salma Berrada"] },
    { policyNumber: "AP-2026-00003", clientCompany: "Coopérative Agricole du Souss", clientActivity: "Agriculture et conditionnement", clientAddress: "Route de Taroudant, zone agricole", clientCity: "Agadir", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 30, provider: "Atlas Protection" },
    { policyNumber: "AP-2026-00004", clientCompany: "Imprimerie du Détroit", clientActivity: "Imprimerie et édition", clientAddress: "7, avenue Youssef Ibn Tachfine", clientCity: "Tanger", type: "GLB" as const, status: "SPD" as const, statusDaysAgo: 10, provider: "Atlas Protection" },
    { policyNumber: "RA-2026-00005", clientCompany: "Atelier Mécanique Rif", clientActivity: "Réparation automobile", clientAddress: "15, route de Sefrou", clientCity: "Fès", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 22, provider: "Rif Assurance" },
    { policyNumber: "RA-2026-00006", clientCompany: "Hôtel Bab Mansour", clientActivity: "Hôtellerie et restauration", clientAddress: "3, place El Hedim", clientCity: "Meknès", type: "NMT" as const, status: "VLD" as const, statusDaysAgo: 16, provider: "Rif Assurance", coveredEmployees: ["Youssef Ait Lahcen"] },
    { policyNumber: "RA-2026-00007", clientCompany: "Transport Al Waha", clientActivity: "Transport de voyageurs", clientAddress: "28, avenue Mohammed VI", clientCity: "Marrakech", type: "GLB" as const, status: "TRM" as const, statusDaysAgo: 15, provider: "Rif Assurance" },
    { policyNumber: "AM-2026-00008", clientCompany: "Menuiserie Tafilalet", clientActivity: "Menuiserie et ameublement", clientAddress: "Zone artisanale, lot 14", clientCity: "Errachidia", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 20, provider: "Al Amal Mutuelle" },
    { policyNumber: "AM-2026-00009", clientCompany: "Riad Construction", clientActivity: "Construction et rénovation", clientAddress: "11, rue Oued Sebou", clientCity: "Rabat", type: "NMT" as const, status: "VLD" as const, statusDaysAgo: 14, provider: "Al Amal Mutuelle", coveredEmployees: ["Nadia Alaoui"] },
    { policyNumber: "AM-2026-00010", clientCompany: "Textile Al Qods", clientActivity: "Textile et confection", clientAddress: "Zone industrielle Bir Rami", clientCity: "Kénitra", type: "NMT" as const, status: "SPD" as const, statusDaysAgo: 20, provider: "Al Amal Mutuelle" },
    { policyNumber: "SP-2026-00011", clientCompany: "Exploitation Agricole Saïss", clientActivity: "Agriculture et arboriculture", clientAddress: "Route de Sefrou, ferme 8", clientCity: "Meknès", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 25, provider: "Sahara Prévoyance" },
    { policyNumber: "SP-2026-00012", clientCompany: "Pêche Atlantique Safi", clientActivity: "Pêche et transformation des produits de la mer", clientAddress: "Port de Safi, quai 3", clientCity: "Safi", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 28, provider: "Sahara Prévoyance" },
    { policyNumber: "SP-2026-00013", clientCompany: "Carrières du Moyen Atlas", clientActivity: "Extraction et matériaux de construction", clientAddress: "Route de Fquih Ben Salah, km 6", clientCity: "Béni Mellal", type: "GLB" as const, status: "TRM" as const, statusDaysAgo: 22, provider: "Sahara Prévoyance" },
    { policyNumber: "MS-2026-00014", clientCompany: "Énergies du Sud", clientActivity: "Énergies renouvelables", clientAddress: "6, avenue Al Moukawama", clientCity: "Ouarzazate", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 19, provider: "Maghreb Sécurité" },
    { policyNumber: "MS-2026-00015", clientCompany: "Groupe Scolaire Al Fajr", clientActivity: "Enseignement privé", clientAddress: "24, avenue Fal Ould Oumeir", clientCity: "Rabat", type: "NMT" as const, status: "VLD" as const, statusDaysAgo: 17, provider: "Maghreb Sécurité", coveredEmployees: ["Amina Chraibi", "Omar Fassi"] },
    { policyNumber: "MS-2026-00016", clientCompany: "BTP Essaouira", clientActivity: "Construction et travaux publics", clientAddress: "Zone d'activité, lot 22", clientCity: "Essaouira", type: "GLB" as const, status: "SPD" as const, statusDaysAgo: 25, provider: "Maghreb Sécurité" },
    { policyNumber: "TA-2026-00017", clientCompany: "Laboratoires Atlas Marrakech", clientActivity: "Recherche et analyses médicales", clientAddress: "31, boulevard Abdelkrim Khattabi", clientCity: "Marrakech", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 21, provider: "Tadla Assurance" },
    { policyNumber: "TA-2026-00018", clientCompany: "Coopérative Minière de Khouribga", clientActivity: "Services miniers et maintenance", clientAddress: "Route de Béni Mellal, zone industrielle", clientCity: "Khouribga", type: "GLB" as const, status: "VLD" as const, statusDaysAgo: 13, provider: "Tadla Assurance" },
  ] as const;
  const policyIds = new Map(
    tx.insert(insurancePolicies).values(policySeeds.map((policy) => ({
      policyNumber: policy.policyNumber,
      clientCompany: policy.clientCompany,
      clientActivity: policy.clientActivity,
      clientAddress: policy.clientAddress,
      clientCity: policy.clientCity,
      type: policy.type,
      status: policy.status,
      statusDate: at(policy.statusDaysAgo),
      uploadDate: at(policy.statusDaysAgo),
      insuranceProviderId: getId(providerIds, policy.provider, "compagnie d'assurance"),
    }))).returning().all().map(({ id, policyNumber }) => [policyNumber, id] as const),
  );
  tx.insert(insuranceCoverages).values(
    policySeeds.flatMap((policy) =>
      ("coveredEmployees" in policy ? policy.coveredEmployees : []).map((employee) => ({
        policyId: getId(policyIds, policy.policyNumber, "police d'assurance"),
        employee,
      })),
    ),
  ).run();

  const serviceTypeSeeds = [
    { label: "Transport médicalisé", paymentAmount: 350, billingAmount: 450, taxRate: 0, targetProfile: "Ambulance" },
    { label: "Consultation médicale", paymentAmount: 250, billingAmount: 350, taxRate: 0, targetProfile: "Médecin" },
    { label: "Consultation spécialisée", paymentAmount: 450, billingAmount: 600, taxRate: 0, targetProfile: "Médecin" },
    { label: "Hospitalisation", paymentAmount: 1500, billingAmount: 1950, taxRate: 0, targetProfile: "Clinique" },
    { label: "Soins infirmiers", paymentAmount: 160, billingAmount: 220, taxRate: 0, targetProfile: "Infirmier" },
    { label: "Médicaments prescrits", paymentAmount: 80, billingAmount: 105, taxRate: 20, targetProfile: "Pharmacie" },
    { label: "Analyses médicales", paymentAmount: 180, billingAmount: 250, taxRate: 0, targetProfile: "Laboratoire" },
    { label: "Imagerie médicale", paymentAmount: 300, billingAmount: 420, taxRate: 0, targetProfile: "Centre d'imagerie" },
  ];
  const serviceTypeIds = new Map(
    tx.insert(serviceTypes).values(serviceTypeSeeds).returning().all()
      .map(({ id, label }) => [label, id] as const),
  );
  const serviceTypeByLabel = new Map(serviceTypeSeeds.map((serviceType) => [serviceType.label, serviceType] as const));

  const serviceProviderSeeds = [
    { label: "Ambulances Casablanca", profile: "Ambulance", contactName: "Rachid El Amrani", phone: "+212 661 10 20 31", email: "dispatch@ambulances-casa.example.test" },
    { label: "Ambulances du Sud", profile: "Ambulance", contactName: "Khadija Aït Taleb", phone: "+212 662 20 30 42", email: "contact@ambulances-sud.example.test" },
    { label: "Dr Samira El Mansouri", profile: "Médecin", contactName: "Samira El Mansouri", phone: "+212 663 30 40 53", email: "cabinet.elmansouri@example.test" },
    { label: "Cabinet Médical Ibn Sina", profile: "Médecin", contactName: "Youssef Amrani", phone: "+212 664 40 50 64", email: "contact@cabinet-ibnsina.example.test" },
    { label: "Clinique Al Manar", profile: "Clinique", contactName: "Meryem Bennis", phone: "+212 535 60 70 15", email: "admissions@clinique-almanar.example.test" },
    { label: "Soins Atlas à Domicile", profile: "Infirmier", contactName: "Hafsa Idrissi", phone: "+212 665 50 60 76", email: "soins@atlas-domicile.example.test" },
    { label: "Pharmacie Al Amal", profile: "Pharmacie", contactName: "Omar Belkacem", phone: "+212 536 70 80 26", email: "commandes@pharmacie-alamal.example.test" },
    { label: "Laboratoire Al Madina", profile: "Laboratoire", contactName: "Noura Chraibi", phone: "+212 537 80 90 37", email: "accueil@lab-almadina.example.test" },
    { label: "Centre d'Imagerie Al Fath", profile: "Centre d'imagerie", contactName: "Mehdi Alaoui", phone: "+212 538 90 10 48", email: "rendezvous@imagerie-alfath.example.test" },
  ];
  const serviceProviderIds = new Map(
    tx.insert(serviceProviders).values(serviceProviderSeeds).returning().all()
      .map(({ id, label }) => [label, id] as const),
  );
  const providersByProfile = new Map<string, typeof serviceProviderSeeds>();
  for (const provider of serviceProviderSeeds) {
    const matches = providersByProfile.get(provider.profile) ?? [];
    matches.push(provider);
    providersByProfile.set(provider.profile, matches);
  }

  const recordSeeds = [
    { daysAgo: 1, policy: "AP-2026-00001", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "EQP" as const, accidentEvolution: "INT" as const, victimFirstName: "Hamza", victimLastName: "Benali", victimPhone: "+212 661 11 22 31", victimNationalId: "DEMO-CIN-0001", victimJob: "Opérateur de maintenance", reporterName: "Khadija Berrada", reporterPhone: "+212 662 21 32 41", status: "PRG" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Dr Samira El Mansouri", observation: "Déclaration reçue après un incident sur une ligne de production.", services: ["Transport médicalisé", "Consultation médicale"] },
    { daysAgo: 2, policy: "AP-2026-00001", accidentType: "MD" as const, accidentPlace: "OFC" as const, accidentCause: "FTG" as const, accidentEvolution: "INT" as const, victimFirstName: "Imane", victimLastName: "Tazi", victimPhone: "+212 663 31 42 51", victimNationalId: "DEMO-CIN-0002", victimJob: "Assistante comptable", reporterName: "Nabil El Fassi", reporterPhone: "+212 664 41 52 61", status: "CLS" as const, statusReason: null, manager: "Othmane El Fassi", doctor: "Dr Samira El Mansouri", observation: "Consultation réalisée et dossier clôturé après transmission du compte rendu.", services: ["Consultation médicale", "Analyses médicales"] },
    { daysAgo: 3, policy: "AP-2026-00002", accidentType: "AT" as const, accidentPlace: "CST" as const, accidentCause: "FAL" as const, accidentEvolution: "INT" as const, victimFirstName: "Hicham", victimLastName: "Benali", victimPhone: "+212 665 51 62 71", victimNationalId: "DEMO-CIN-0003", victimJob: "Chef d'équipe de chantier", reporterName: "Salma Berrada", reporterPhone: "+212 666 61 72 81", status: "PRG" as const, statusReason: null, manager: "Salma Idrissi", doctor: "Dr Samira El Mansouri", observation: "Chute sans gravité signalée sur un chantier de Casablanca.", services: ["Transport médicalisé", "Consultation médicale", "Imagerie médicale"] },
    { daysAgo: 4, policy: "AP-2026-00002", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "OBJ" as const, accidentEvolution: "INT" as const, victimFirstName: "Anas", victimLastName: "Chafai", victimPhone: "+212 667 71 82 91", victimNationalId: "DEMO-CIN-0004", victimJob: "Électricien", reporterName: "Salma Berrada", reporterPhone: "+212 666 61 72 81", status: "RJC" as const, statusReason: "LMT" as const, manager: "Yasmine Bennis", doctor: null, observation: "Personne absente de la liste nominative transmise avec la police.", services: [] },
    { daysAgo: 5, policy: "AP-2026-00003", accidentType: "MP" as const, accidentPlace: "WKS" as const, accidentCause: "HZD" as const, accidentEvolution: "INT" as const, victimFirstName: "Rachid", victimLastName: "Aït Lahcen", victimPhone: "+212 668 81 92 01", victimNationalId: "DEMO-CIN-0005", victimJob: "Technicien agricole", reporterName: "Meryem El Khatib", reporterPhone: "+212 669 91 02 11", status: "CLS" as const, statusReason: null, manager: "Othmane El Fassi", doctor: "Dr Samira El Mansouri", observation: "Suivi médical terminé après évaluation de l'exposition professionnelle.", services: ["Consultation spécialisée", "Analyses médicales", "Médicaments prescrits"] },
    { daysAgo: 6, policy: "AP-2026-00004", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "EQP" as const, accidentEvolution: "INT" as const, victimFirstName: "Nadia", victimLastName: "Lahlou", victimPhone: "+212 660 12 23 32", victimNationalId: "DEMO-CIN-0006", victimJob: "Conductrice de machine", reporterName: "Amine Oukacha", reporterPhone: "+212 661 22 33 42", status: "RJC" as const, statusReason: "SPD" as const, manager: "Salma Idrissi", doctor: null, observation: "Police suspendue à la date de l'incident ; pièces justificatives demandées.", services: [] },
    { daysAgo: 7, policy: "RA-2026-00005", accidentType: "AT" as const, accidentPlace: "OFC" as const, accidentCause: "OBJ" as const, accidentEvolution: "CMP" as const, victimFirstName: "Mehdi", victimLastName: "El Idrissi", victimPhone: "+212 662 32 43 52", victimNationalId: "DEMO-CIN-0007", victimJob: "Mécanicien automobile", reporterName: "Sanae Alaoui", reporterPhone: "+212 663 42 53 62", status: "DSP" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Youssef Amrani", observation: "Complément d'information demandé concernant les circonstances de l'accident.", services: ["Consultation médicale", "Imagerie médicale"] },
    { daysAgo: 8, policy: "RA-2026-00005", accidentType: "MD" as const, accidentPlace: "OFC" as const, accidentCause: "FTG" as const, accidentEvolution: "RLP" as const, victimFirstName: "Kawtar", victimLastName: "Azzouzi", victimPhone: "+212 664 52 63 72", victimNationalId: "DEMO-CIN-0008", victimJob: "Mécanicienne automobile", reporterName: "Sanae Alaoui", reporterPhone: "+212 663 42 53 62", status: "CLS" as const, statusReason: null, manager: "Othmane El Fassi", doctor: "Dr Samira El Mansouri", observation: "Rechute examinée ; soins prescrits et dossier mis à jour.", services: ["Consultation spécialisée", "Soins infirmiers", "Médicaments prescrits"] },
    { daysAgo: 9, policy: "RA-2026-00006", accidentType: "AT" as const, accidentPlace: "OFC" as const, accidentCause: "FAL" as const, accidentEvolution: "INT" as const, victimFirstName: "Hassan", victimLastName: "Bouzidi", victimPhone: "+212 665 62 73 82", victimNationalId: "DEMO-CIN-0009", victimJob: "Réceptionniste", reporterName: "Youssef Ait Lahcen", reporterPhone: "+212 666 72 83 92", status: "RJC" as const, statusReason: "LMT" as const, manager: "Salma Idrissi", doctor: null, observation: "Le salarié n'apparaît pas sur la liste nominative de la police.", services: [] },
    { daysAgo: 10, policy: "RA-2026-00006", accidentType: "MD" as const, accidentPlace: "OFC" as const, accidentCause: "FTG" as const, accidentEvolution: "INT" as const, victimFirstName: "Youssef", victimLastName: "Ait Lahcen", victimPhone: "+212 667 82 94 03", victimNationalId: "DEMO-CIN-0010", victimJob: "Responsable d'hébergement", reporterName: "Youssef Ait Lahcen", reporterPhone: "+212 666 72 83 92", status: "PRG" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Youssef Amrani", observation: "Consultation de médecine du travail planifiée à Meknès.", services: ["Consultation médicale", "Analyses médicales"] },
    { daysAgo: 11, policy: "RA-2026-00007", accidentType: "AT" as const, accidentPlace: "RUT" as const, accidentCause: "FAL" as const, accidentEvolution: "INT" as const, victimFirstName: "Omar", victimLastName: "Fadili", victimPhone: "+212 668 92 04 13", victimNationalId: "DEMO-CIN-0011", victimJob: "Chauffeur de minibus", reporterName: "Siham El Amrani", reporterPhone: "+212 669 02 14 23", status: "RJC" as const, statusReason: "TRM" as const, manager: "Othmane El Fassi", doctor: null, observation: "Contrat résilié avant la date déclarée de l'accident.", services: [] },
    { daysAgo: 12, policy: "AM-2026-00008", accidentType: "SS" as const, accidentPlace: "OFC" as const, accidentCause: "OBJ" as const, accidentEvolution: "INT" as const, victimFirstName: "Amina", victimLastName: "Chraibi", victimPhone: "+212 660 13 24 33", victimNationalId: "DEMO-CIN-0012", victimJob: "Menuisière", reporterName: "Driss El Mansouri", reporterPhone: "+212 661 23 34 43", status: "PRG" as const, statusReason: null, manager: "Salma Idrissi", doctor: "Dr Samira El Mansouri", observation: "Demande de prise en charge médicale reçue depuis l'atelier.", services: ["Consultation médicale", "Soins infirmiers"] },
    { daysAgo: 13, policy: "AM-2026-00009", accidentType: "AT" as const, accidentPlace: "CST" as const, accidentCause: "EQP" as const, accidentEvolution: "INT" as const, victimFirstName: "Nadia", victimLastName: "Alaoui", victimPhone: "+212 662 33 45 54", victimNationalId: "DEMO-CIN-0013", victimJob: "Technicienne en bâtiment", reporterName: "Nadia Alaoui", reporterPhone: "+212 662 33 45 54", status: "PRG" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Youssef Amrani", observation: "Dossier nominatif vérifié ; visite médicale de contrôle à programmer.", services: ["Consultation médicale", "Imagerie médicale"] },
    { daysAgo: 14, policy: "AM-2026-00009", accidentType: "AT" as const, accidentPlace: "CST" as const, accidentCause: "FAL" as const, accidentEvolution: "INT" as const, victimFirstName: "Saïd", victimLastName: "El Gharbi", victimPhone: "+212 663 43 56 65", victimNationalId: "DEMO-CIN-0014", victimJob: "Manœuvre", reporterName: "Nadia Alaoui", reporterPhone: "+212 662 33 45 54", status: "RJC" as const, statusReason: "LMT" as const, manager: "Othmane El Fassi", doctor: null, observation: "Identité absente de la liste des salariés couverts.", services: [] },
    { daysAgo: 15, policy: "AM-2026-00010", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "OBJ" as const, accidentEvolution: "INT" as const, victimFirstName: "Mounir", victimLastName: "Zerouali", victimPhone: "+212 664 53 67 76", victimNationalId: "DEMO-CIN-0015", victimJob: "Opérateur textile", reporterName: "Latifa Bennis", reporterPhone: "+212 665 63 78 87", status: "RJC" as const, statusReason: "SPD" as const, manager: "Salma Idrissi", doctor: null, observation: "Police nominative suspendue ; dossier transmis pour vérification.", services: [] },
    { daysAgo: 16, policy: "SP-2026-00011", accidentType: "MD" as const, accidentPlace: "WKS" as const, accidentCause: "HZD" as const, accidentEvolution: "RLP" as const, victimFirstName: "Fatima", victimLastName: "El Mansouri", victimPhone: "+212 666 73 89 98", victimNationalId: "DEMO-CIN-0016", victimJob: "Ouvrière agricole", reporterName: "Abdelkader Tazi", reporterPhone: "+212 667 83 90 09", status: "CLS" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Dr Samira El Mansouri", observation: "Suivi terminé après traitement d'une irritation liée à l'activité agricole.", services: ["Consultation spécialisée", "Médicaments prescrits"] },
    { daysAgo: 17, policy: "SP-2026-00012", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "OBJ" as const, accidentEvolution: "INT" as const, victimFirstName: "Brahim", victimLastName: "Alaoui", victimPhone: "+212 668 93 01 10", victimNationalId: "DEMO-CIN-0017", victimJob: "Agent de quai", reporterName: "Naima El Fassi", reporterPhone: "+212 669 03 12 21", status: "ABN" as const, statusReason: null, manager: "Othmane El Fassi", doctor: null, observation: "Demande classée sans suite après retrait par le déclarant.", services: [] },
    { daysAgo: 18, policy: "SP-2026-00013", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "EQP" as const, accidentEvolution: "INT" as const, victimFirstName: "Khalid", victimLastName: "Bennani", victimPhone: "+212 660 14 25 34", victimNationalId: "DEMO-CIN-0018", victimJob: "Conducteur d'engins", reporterName: "Zineb Chraibi", reporterPhone: "+212 661 24 35 44", status: "RJC" as const, statusReason: "TRM" as const, manager: "Salma Idrissi", doctor: null, observation: "Police résiliée ; la demande de prise en charge a été rejetée.", services: [] },
    { daysAgo: 19, policy: "MS-2026-00014", accidentType: "MP" as const, accidentPlace: "WKS" as const, accidentCause: "HZD" as const, accidentEvolution: "INT" as const, victimFirstName: "Meryem", victimLastName: "Boukili", victimPhone: "+212 662 34 46 55", victimNationalId: "DEMO-CIN-0019", victimJob: "Technicienne solaire", reporterName: "Hamid El Khatib", reporterPhone: "+212 663 44 57 66", status: "PRG" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Youssef Amrani", observation: "Évaluation médicale en cours après exposition prolongée à la chaleur.", services: ["Consultation spécialisée", "Soins infirmiers", "Analyses médicales"] },
    { daysAgo: 20, policy: "MS-2026-00015", accidentType: "AT" as const, accidentPlace: "OFC" as const, accidentCause: "FAL" as const, accidentEvolution: "CMP" as const, victimFirstName: "Amina", victimLastName: "Chraibi", victimPhone: "+212 664 54 68 77", victimNationalId: "DEMO-CIN-0020", victimJob: "Enseignante", reporterName: "Amina Chraibi", reporterPhone: "+212 664 54 68 77", status: "CLS" as const, statusReason: null, manager: "Othmane El Fassi", doctor: "Dr Samira El Mansouri", observation: "Complément médical ajouté ; reprise autorisée par le médecin.", services: ["Consultation médicale", "Imagerie médicale"] },
    { daysAgo: 21, policy: "MS-2026-00016", accidentType: "AT" as const, accidentPlace: "CST" as const, accidentCause: "FAL" as const, accidentEvolution: "INT" as const, victimFirstName: "Adil", victimLastName: "Lamrani", victimPhone: "+212 665 64 79 88", victimNationalId: "DEMO-CIN-0021", victimJob: "Maçon", reporterName: "Bouchra El Idrissi", reporterPhone: "+212 666 74 80 99", status: "RJC" as const, statusReason: "SPD" as const, manager: "Salma Idrissi", doctor: null, observation: "Prise en charge suspendue jusqu'à régularisation de la police.", services: [] },
    { daysAgo: 22, policy: "TA-2026-00017", accidentType: "AT" as const, accidentPlace: "WKS" as const, accidentCause: "EQP" as const, accidentEvolution: "INT" as const, victimFirstName: "Othmane", victimLastName: "Fassi", victimPhone: "+212 667 84 91 00", victimNationalId: "DEMO-CIN-0022", victimJob: "Préparateur en laboratoire", reporterName: "Noura Chraibi", reporterPhone: "+212 668 94 02 11", status: "DSP" as const, statusReason: null, manager: "Yasmine Bennis", doctor: "Youssef Amrani", observation: "Évaluation des circonstances en attente de pièces complémentaires.", services: ["Consultation médicale", "Analyses médicales"] },
    { daysAgo: 23, policy: "TA-2026-00018", accidentType: "VP" as const, accidentPlace: "OFC" as const, accidentCause: null, accidentEvolution: "INT" as const, victimFirstName: "Sanae", victimLastName: "El Amrani", victimPhone: "+212 669 04 13 22", victimNationalId: "DEMO-CIN-0023", victimJob: "Gestionnaire de maintenance", reporterName: "Reda Benjelloun", reporterPhone: "+212 660 15 26 35", status: "PRG" as const, statusReason: null, manager: "Othmane El Fassi", doctor: null, observation: "Vérification administrative de la police et des garanties demandée.", services: ["Consultation médicale"] },
    { daysAgo: 24, policy: "TA-2026-00018", accidentType: "MD" as const, accidentPlace: "OFC" as const, accidentCause: "FTG" as const, accidentEvolution: "INT" as const, victimFirstName: "Karim", victimLastName: "Berrada", victimPhone: "+212 661 25 36 45", victimNationalId: "DEMO-CIN-0024", victimJob: "Agent de maintenance minière", reporterName: "Reda Benjelloun", reporterPhone: "+212 660 15 26 35", status: "CLS" as const, statusReason: null, manager: "Salma Idrissi", doctor: "Dr Samira El Mansouri", observation: "Bilan médical transmis et dossier clôturé.", services: ["Consultation spécialisée", "Médicaments prescrits"] },
  ] as const;
  const recordIds = new Map(
    tx.insert(medicalRecords).values(recordSeeds.map((record) => {
      const accidentDate = at(record.daysAgo, 8);
      return {
        reference: medicalRecordReference(accidentDate),
        policyId: getId(policyIds, record.policy, "police d'assurance"),
        reportingDate: at(record.daysAgo, 9),
        reporterName: record.reporterName,
        reporterPhone: record.reporterPhone,
        accidentDate,
        accidentType: record.accidentType,
        accidentPlace: record.accidentPlace,
        accidentCause: record.accidentCause,
        accidentEvolution: record.accidentEvolution,
        victimFirstName: record.victimFirstName,
        victimLastName: record.victimLastName,
        victimPhone: record.victimPhone,
        victimNationalId: record.victimNationalId,
        victimJob: record.victimJob,
        status: record.status,
        statusReason: record.statusReason,
        regulatoryDoctor: record.doctor,
        manager: record.manager,
        observation: record.observation,
        lastUpdated: at(Math.max(0, record.daysAgo - 1), 16),
        lastUpdater: record.manager,
      };
    })).returning().all().map(({ id, reference }) => [String(reference), id] as const),
  );
  const recordSeedByReference = new Map(
    recordSeeds.map((record) => [String(medicalRecordReference(at(record.daysAgo, 8))), record] as const),
  );
  const recordMetadataById = new Map(
    Array.from(recordIds, ([reference, id]) => [id, getValue(recordSeedByReference, reference, "dossier médical")] as const),
  );
  const policyByNumber = new Map(policySeeds.map((policy) => [policy.policyNumber, policy] as const));

  const serviceObservations: Record<string, string> = {
    "Transport médicalisé": "Transport médicalisé vers le centre de soins.",
    "Consultation médicale": "Examen clinique réalisé et recommandations consignées.",
    "Consultation spécialisée": "Avis spécialisé transmis au médecin traitant.",
    Hospitalisation: "Prise en charge hospitalière et surveillance médicale.",
    "Soins infirmiers": "Soins infirmiers réalisés selon la prescription médicale.",
    "Médicaments prescrits": "Médicaments délivrés conformément à l'ordonnance.",
    "Analyses médicales": "Prélèvements analysés ; résultats transmis au dossier.",
    "Imagerie médicale": "Examen d'imagerie réalisé et compte rendu disponible.",
  };
  const medicalServices = tx.insert(services).values(
    recordSeeds.flatMap((record, recordIndex) => {
      const reference = String(medicalRecordReference(at(record.daysAgo, 8)));
      const recordId = getId(recordIds, reference, "dossier médical");
      const policy = getValue(policyByNumber, record.policy, "police d'assurance");
      return record.services.map((serviceTypeLabel, serviceIndex) => {
        const serviceType = getValue(serviceTypeByLabel, serviceTypeLabel, "type de service");
        const providers = providersByProfile.get(serviceType.targetProfile) ?? [];
        if (!providers.length) throw new Error(`Aucun prestataire pour le profil ${serviceType.targetProfile}.`);
        const provider = providers[(recordIndex + serviceIndex) % providers.length];
        if (!provider) throw new Error(`Prestataire manquant pour le profil ${serviceType.targetProfile}.`);
        return {
          medicalRecordId: recordId,
          serviceTypeId: getId(serviceTypeIds, serviceTypeLabel, "type de service"),
          serviceProviderId: getId(serviceProviderIds, provider.label, "prestataire médical"),
          date: at(Math.max(0, record.daysAgo - serviceIndex), 13 + serviceIndex),
          place: `Centre de soins de ${policy.clientCity}`,
          observation: serviceObservations[serviceTypeLabel],
          paymentAmount: serviceType.paymentAmount,
          billingAmount: serviceType.billingAmount,
          taxRate: serviceType.taxRate,
        };
      });
    }),
  ).returning().all();

  const certificateTypes = ["INIT", "PROL", "AGGR", "ABLA", "RECO", "WORK", "RELA"] as const;
  const certificateObservations = [
    "Certificat initial établi après examen médical.",
    "Prolongation prescrite à la suite du contrôle clinique.",
    "État de santé aggravé ; suivi médical recommandé.",
    "Certificat de guérison transmis au dossier.",
    "Reprise du travail autorisée avec aménagement temporaire.",
    "Rechute constatée et prise en charge renouvelée.",
  ];
  let certificateIndex = 0;
  const certificateSpecs = recordSeeds.flatMap((record, index) => {
    if (record.status === "RJC" || record.status === "ABN") return [];
    const primaryType = certificateTypes[certificateIndex % certificateTypes.length];
    certificateIndex += 1;
    if (!primaryType) throw new Error("Type de certificat médical manquant.");
    const recordId = getId(
      recordIds,
      String(medicalRecordReference(at(record.daysAgo, 8))),
      "dossier médical",
    );
    const makeCertificate = (offset: number, type: typeof certificateTypes[number]) => {
      const dayCount = 3 + ((index + offset) % 8);
      const startDate = at(record.daysAgo - offset, 9);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + dayCount);
      return {
        medicalRecordId: recordId,
        type,
        compensationRate: [80, 90, 100][(index + offset) % 3] ?? 100,
        dayCount,
        startDate,
        endDate,
        observation: certificateObservations[(index + offset) % certificateObservations.length],
      };
    };
    const certificates = [makeCertificate(0, primaryType)];
    if (index % 3 === 0) certificates.push(makeCertificate(2, "PROL"));
    return certificates;
  });
  tx.insert(medicalCertificates).values(certificateSpecs).run();
  const certificateRecordIds = new Set(certificateSpecs.map(({ medicalRecordId }) => medicalRecordId));

  const invoiceableRecords = recordSeeds.filter(
    (record) => record.services.length > 0 && certificateRecordIds.has(
      getId(recordIds, String(medicalRecordReference(at(record.daysAgo, 8))), "dossier médical"),
    ),
  );
  const invoiceSpecs = invoiceableRecords.map((record, index) => {
    const medicalRecordId = getId(
      recordIds,
      String(medicalRecordReference(at(record.daysAgo, 8))),
      "dossier médical",
    );
    const recordServices = medicalServices.filter((service) => service.medicalRecordId === medicalRecordId);
    if (!recordServices.length) throw new Error(`Aucun service à facturer pour le dossier ${medicalRecordId}.`);
    const totalAmount = roundAmount(recordServices.reduce(
      (total, service) => total + service.billingAmount * (1 + service.taxRate / 100),
      0,
    ));
    const issueDate = at(Math.max(0, record.daysAgo - 1), 10);
    return {
      medicalRecordId,
      reference: annualReference(issueDate, index + 1, 6),
      issueDate,
      totalAmount,
    };
  });
  const invoiceRows = tx.insert(invoices).values(invoiceSpecs).returning().all();
  for (const invoice of invoiceRows) {
    const recordServices = medicalServices.filter((service) => service.medicalRecordId === invoice.medicalRecordId);
    tx.update(services)
      .set({ invoiceId: invoice.id })
      .where(inArray(services.id, recordServices.map(({ id }) => id)))
      .run();
  }

  const collectionGroups = new Map<string, typeof invoiceRows>();
  for (const invoice of invoiceRows) {
    const record = getValue(recordMetadataById, invoice.medicalRecordId, "dossier médical");
    const policy = getValue(policyByNumber, record.policy, "police d'assurance");
    const invoices = collectionGroups.get(policy.provider) ?? [];
    invoices.push(invoice);
    collectionGroups.set(policy.provider, invoices);
  }
  const paymentModes = ["VRM", "CHQ", "CSH"] as const;
  const banks = ["Attijariwafa Bank", "Banque Populaire", "Bank of Africa", "CIH Bank", "Crédit du Maroc"] as const;
  const collectionSpecs = Array.from(collectionGroups.entries()).map(([provider, invoices], index) => {
    const collected = index % 2 === 0;
    const requestDate = at(Math.min(index + 1, 12), 11);
    return {
      provider,
      invoiceIds: invoices.map(({ id }) => id),
      reference: annualReference(requestDate, index + 1, 4),
      insuranceProviderId: getId(providerIds, provider, "compagnie d'assurance"),
      requestDate,
      totalAmount: roundAmount(invoices.reduce((total, invoice) => total + invoice.totalAmount, 0)),
      paymentMode: collected ? paymentModes[index % paymentModes.length] : null,
      paymentReference: collected ? `VIR-DEMO-2026-${String(index + 1).padStart(3, "0")}` : null,
      bank: collected ? banks[index % banks.length] : null,
      collected,
      collectionDate: collected ? at(index, 15) : null,
    };
  });
  const collectionRows = tx.insert(invoiceCollections).values(
    collectionSpecs.map((collection) => ({
      reference: collection.reference,
      insuranceProviderId: collection.insuranceProviderId,
      requestDate: collection.requestDate,
      totalAmount: collection.totalAmount,
      paymentMode: collection.paymentMode,
      paymentReference: collection.paymentReference,
      bank: collection.bank,
      collected: collection.collected,
      collectionDate: collection.collectionDate,
    })),
  ).returning().all();
  const collectionSpecByReference = new Map(
    collectionSpecs.map((collection) => [String(collection.reference), collection] as const),
  );
  for (const collection of collectionRows) {
    const spec = getValue(collectionSpecByReference, String(collection.reference), "encaissement");
    tx.update(invoices)
      .set({ collectionId: collection.id })
      .where(inArray(invoices.id, spec.invoiceIds))
      .run();
  }

  const settlementSpecs = serviceProviderSeeds.flatMap((provider, index) => {
    const providerId = getId(serviceProviderIds, provider.label, "prestataire médical");
    const providerServices = medicalServices.filter((service) => service.serviceProviderId === providerId);
    if (!providerServices.length) return [];
    const settled = index % 3 !== 0;
    const receptionDate = at(Math.min(index * 2, 14), 10);
    return [{
      provider: provider.label,
      serviceIds: providerServices.map(({ id }) => id),
      reference: annualReference(receptionDate, index + 1, 4),
      serviceProviderId: providerId,
      receptionDate,
      totalAmount: roundAmount(providerServices.reduce((total, service) => total + service.paymentAmount, 0)),
      paymentMode: settled ? paymentModes[index % paymentModes.length] : null,
      paymentReference: settled ? `REG-DEMO-2026-${String(index + 1).padStart(3, "0")}` : null,
      bank: settled ? banks[index % banks.length] : null,
      settled,
      settlementDate: settled ? at(Math.max(0, index * 2 - 1), 15) : null,
    }];
  });
  const settlementRows = tx.insert(invoiceSettlements).values(
    settlementSpecs.map((settlement) => ({
      reference: settlement.reference,
      serviceProviderId: settlement.serviceProviderId,
      receptionDate: settlement.receptionDate,
      totalAmount: settlement.totalAmount,
      paymentMode: settlement.paymentMode,
      paymentReference: settlement.paymentReference,
      bank: settlement.bank,
      settled: settlement.settled,
      settlementDate: settlement.settlementDate,
    })),
  ).returning().all();
  const settlementSpecByReference = new Map(
    settlementSpecs.map((settlement) => [String(settlement.reference), settlement] as const),
  );
  for (const settlement of settlementRows) {
    const spec = getValue(settlementSpecByReference, String(settlement.reference), "règlement");
    tx.update(services)
      .set({ settlementId: settlement.id })
      .where(inArray(services.id, spec.serviceIds))
      .run();
  }

  const documentSpecs = recordSeeds.flatMap((record, index) => {
    const medicalRecordId = getId(
      recordIds,
      String(medicalRecordReference(at(record.daysAgo, 8))),
      "dossier médical",
    );
    const generationDate = at(Math.max(0, record.daysAgo - 1), 10);
    const additionalType: "CLOT" | "VERI" | "OUVE" | "PEC" = record.status === "CLS"
      ? "CLOT"
      : record.accidentType === "VP"
        ? "VERI"
        : record.status === "PRG"
          ? "OUVE"
          : "PEC";
    return [
      {
        medicalRecordId,
        type: "DECL" as const,
        generationDate,
        observation: "Dossier médical archivé.",
      },
      {
        medicalRecordId,
        type: additionalType,
        generationDate: at(Math.max(0, record.daysAgo - 2), 11),
        observation: index % 2 === 0 ? "Document transmis au dossier." : null,
      },
    ];
  });
  tx.insert(medicalDocuments).values(documentSpecs).run();

  return {
    insuranceProviders: providerIds.size,
    insuranceCommissions: commissionRates.length * insuranceProviderSeeds.length,
    insurancePolicies: policyIds.size,
    insuranceCoverages: policySeeds.reduce(
      (total, policy) => total + ("coveredEmployees" in policy ? policy.coveredEmployees.length : 0),
      0,
    ),
    serviceTypes: serviceTypeIds.size,
    serviceProviders: serviceProviderIds.size,
    medicalRecords: recordIds.size,
    medicalServices: medicalServices.length,
    invoices: invoiceRows.length,
    invoiceCollections: collectionRows.length,
    invoiceSettlements: settlementRows.length,
    medicalCertificates: certificateSpecs.length,
    medicalDocuments: documentSpecs.length,
  };
});

console.info("Données de démonstration générées :");
for (const [table, count] of Object.entries(counts)) console.info(`  ${table} : ${count}`);
db.$client.close();
