
export enum LineaName {
  L1 = 'Linea 1',
  L2 = 'Linea 2',
  L3 = 'Linea 3 (Manuale)',
  CAL_A = 'Calibratrice A'
}

export interface Prodotto {
  id: string;
  codice: string; // Es. "UVA"
  nome: string; 
  categorie: string[]; 
  calibri: string[]; 
}

export interface Varieta {
  id: string;
  prodottoId: string;
  codice: string; // Es. "CRI"
  nome: string; 
  categoria?: string; 
}

export interface SiglaLotto {
  id: string;
  code: string; // Questo funge già da codice univoco
  produttore: string;
  varietaId: string; 
  campo: string;
}

export interface Articolo {
  id: string;
  codice: string; // Es. "10x500"
  nome: string; 
  prodottoId?: string; // Opzionale: se undefined, è valido per tutti i prodotti
  varietaId?: string; 
  categoria?: string; 
  pesoColloTeorico: number;
  tipoPeso: 'EGALIZZATO' | 'USCENTE';
}

export interface Imballo {
  id: string;
  codice: string; // Es. "CPR6416"
  nome: string; // Es. "Cassetta CPR 6416"
}

export interface Turno {
  id: string;
  inizio: string;
  fine?: string;
  operatore: string;
  status: 'APERTO' | 'CHIUSO';
}

export interface SessioneLinea {
  id: string;
  turnoId: string;
  linea: LineaName;
  siglaLottoId: string; 
  dataIngresso: string; 
  articoloId: string;
  inizio: string;
  fine?: string;
  warningSovrapposizione?: boolean;
  note?: string;
}

export interface Pedana {
  id: string;
  sessioneId: string;
  stickerCode: string;
  numeroColli: number;
  pesoTotale: number;
  timestamp: string;
  imballo?: string; // Salviamo il nome dell'imballo per semplicità storica
  calibro?: string;
  // Snapshots per storicizzare i dati al momento della creazione
  snapshotArticolo?: { id: string; nome: string; codice: string };
  snapshotLotto?: { id: string; code: string; };
}

export interface Scarto {
  id: string;
  turnoId: string;
  siglaLottoId: string; 
  dataIngresso: string; 
  tipologia: string;
  peso: number;
  timestamp: string;
  sessioneId?: string;
}

export interface AppState {
  turni: Turno[];
  sessioni: SessioneLinea[];
  pedane: Pedana[];
  scarti: Scarto[];
  // Master Data (Anagrafiche)
  prodotti: Prodotto[];
  varieta: Varieta[];
  articoli: Articolo[];
  sigleLotto: SiglaLotto[];
  imballi: Imballo[];
}
