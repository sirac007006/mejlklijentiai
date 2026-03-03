// src/professions.js - Profesije i gradovi za pretragu

const PROFESSIONS = [
  {
    id: 'frizeri',
    name: 'Frizeri',
    searchQueries: ['frizer', 'frizerski salon', 'hair salon', 'berber'],
    emailContext: 'frizerski salon u koji klijenti mogu da zakazuju termine online, pregledaju vaše radove i cijene usluga',
    suggestedFeatures: 'online zakazivanje termina, galerija radova, cjenovnik usluga'
  },
  {
    id: 'restorani',
    name: 'Restorani',
    searchQueries: ['restoran', 'restaurant'],
    emailContext: 'restoran sa online menijem, mogućnošću rezervacije stolova i narudžbine za dostavu',
    suggestedFeatures: 'online meni, rezervacija stolova, narudžbina za dostavu, galerija jela'
  },
  {
    id: 'kafici',
    name: 'Kafići',
    searchQueries: ['kafić', 'cafe', 'coffee shop', 'caffe bar'],
    emailContext: 'kafić gdje gosti mogu da pogledaju meni, radno vrijeme i lokaciju prije dolaska',
    suggestedFeatures: 'meni sa cijenama, galerija ambijenta, radno vrijeme, lokacija na mapi'
  },
  {
    id: 'brza_hrana',
    name: 'Brza hrana',
    searchQueries: ['brza hrana', 'fast food', 'pečenjara', 'ćevabdžinica', 'buregdžinica', 'pizzerija'],
    emailContext: 'objekat brze hrane sa online naručivanjem, menijem i informacijama o dostavi',
    suggestedFeatures: 'online meni, naručivanje hrane, dostava, akcije i ponude'
  },
  {
    id: 'teretane',
    name: 'Teretane',
    searchQueries: ['teretana', 'fitnes centar', 'gym', 'fitness'],
    emailContext: 'teretanu sa informacijama o članarinama, rasporedu grupnih treninga i trenerima',
    suggestedFeatures: 'cjenovnik članarina, raspored treninga, profili trenera, online prijava'
  },
  {
    id: 'taxi',
    name: 'Taxi službe',
    searchQueries: ['taxi', 'taksi služba', 'prevoz putnika'],
    emailContext: 'taxi službu sa mogućnošću online naručivanja vožnje, cjenovnikom i kontakt informacijama',
    suggestedFeatures: 'online naručivanje, cjenovnik, rute, kontakt informacije'
  },
  {
    id: 'apoteke',
    name: 'Apoteke',
    searchQueries: ['apoteka', 'ljekarna', 'pharmacy'],
    emailContext: 'apoteku sa pregledom dostupnih proizvoda, dežurstvima i mogućnošću online narudžbine',
    suggestedFeatures: 'pregled proizvoda, radno vrijeme, dežurstva, online narudžbina'
  },
  {
    id: 'privatne_klinike',
    name: 'Privatne klinike',
    searchQueries: ['privatna klinika', 'privatna ordinacija', 'poliklinika'],
    emailContext: 'kliniku sa online zakazivanjem pregleda, informacijama o ljekarima i uslugama',
    suggestedFeatures: 'online zakazivanje, profili ljekara, usluge i cijene, kontakt'
  },
  {
    id: 'pet_shopovi',
    name: 'Pet shopovi',
    searchQueries: ['pet shop', 'prodavnica za životinje', 'veterinarska apoteka'],
    emailContext: 'pet shop sa online prodajom proizvoda za kućne ljubimce, katalogom i dostavom',
    suggestedFeatures: 'online prodavnica, katalog proizvoda, dostava, savjeti za njegu'
  },
  {
    id: 'oftalmolozi',
    name: 'Oftalmolozi',
    searchQueries: ['oftalmolog', 'očni ljekar', 'optika', 'optičar'],
    emailContext: 'oftalmološku ordinaciju sa online zakazivanjem, informacijama o uslugama i ljekarima',
    suggestedFeatures: 'online zakazivanje, usluge, ljekari, radno vrijeme'
  },
  {
    id: 'dermatolozi',
    name: 'Dermatolozi',
    searchQueries: ['dermatolog', 'dermatološka ordinacija', 'kožni ljekar'],
    emailContext: 'dermatološku ordinaciju sa online zakazivanjem i pregledom usluga',
    suggestedFeatures: 'online zakazivanje, pregled usluga, prije/poslije galerija'
  },
  {
    id: 'stomatolozi',
    name: 'Stomatolozi',
    searchQueries: ['stomatolog', 'zubar', 'stomatološka ordinacija', 'dentalna ordinacija'],
    emailContext: 'stomatološku ordinaciju sa online zakazivanjem, cjenovnikom i informacijama o uslugama',
    suggestedFeatures: 'online zakazivanje, usluge, cjenovnik, prije/poslije galerija'
  },
  {
    id: 'pedijatri',
    name: 'Pedijatri',
    searchQueries: ['pedijatar', 'dječiji ljekar', 'pedijatrijska ordinacija'],
    emailContext: 'pedijatrijsku ordinaciju sa online zakazivanjem i korisnim savjetima za roditelje',
    suggestedFeatures: 'online zakazivanje, savjeti za roditelje, vakcinalni kalendar'
  },
  {
    id: 'privatni_vozaci',
    name: 'Privatni vozači / Transfer',
    searchQueries: ['privatni vozač', 'transfer', 'rent a car', 'iznajmljivanje vozila'],
    emailContext: 'uslugu prevoza sa online rezervacijom, cjenovnikom i pregledom vozila',
    suggestedFeatures: 'online rezervacija, cjenovnik, vozila, rute i destinacije'
  },
  {
    id: 'vinarije',
    name: 'Vinarije',
    searchQueries: ['vinarija', 'vinski podrum', 'winery'],
    emailContext: 'vinariju sa pregledom vina, mogućnošću online narudžbine i informacijama o degustacijama',
    suggestedFeatures: 'katalog vina, online prodaja, degustacije, priča o vinariji'
  },
  {
    id: 'agencije',
    name: 'Agencije',
    searchQueries: ['turistička agencija', 'agencija za nekretnine', 'agencija za zapošljavanje'],
    emailContext: 'agenciju sa pregledom usluga, ponuda i mogućnošću online kontakta',
    suggestedFeatures: 'ponude i usluge, online prijava, kontakt forme, galerija'
  },
  {
    id: 'kozmeticarke',
    name: 'Kozmetičarke',
    searchQueries: ['kozmetički salon', 'kozmetičarka', 'beauty salon', 'salon ljepote'],
    emailContext: 'kozmetički salon sa online zakazivanjem, cjenovnikom tretmana i galerijom radova',
    suggestedFeatures: 'online zakazivanje, cjenovnik, galerija prije/poslije, tretmani'
  },
  {
    id: 'noktarke',
    name: 'Noktarke',
    searchQueries: ['salon za nokte', 'manikir', 'pedikir', 'nail salon', 'noktarica'],
    emailContext: 'salon za nokte sa online zakazivanjem termina, galerijom dizajna i cjenovnikom',
    suggestedFeatures: 'online zakazivanje, galerija dizajna, cjenovnik, recenzije klijenata'
  },
  {
    id: 'sminkerke',
    name: 'Šminkerke / Make-up artisti',
    searchQueries: ['šminkerka', 'make up artist', 'makeup salon', 'šminkanje'],
    emailContext: 'make-up studio sa portfoliom radova, cjenovnikom i online zakazivanjem',
    suggestedFeatures: 'portfolio, online zakazivanje, cjenovnik, recenzije'
  },
  {
    id: 'cvjecare',
    name: 'Cvjećare',
    searchQueries: ['cvjećara', 'cvećara', 'flower shop'],
    emailContext: 'cvjećaru sa online naručivanjem buketa, dostavom cvijeća i katalogom aranžmana',
    suggestedFeatures: 'online naručivanje, katalog, dostava, posebne prilike'
  },
  {
    id: 'pekare',
    name: 'Pekare',
    searchQueries: ['pekara', 'bakery', 'poslastičarnica', 'slastičarna'],
    emailContext: 'pekaru/poslastičarnicu sa prikazom proizvoda, cijenama i mogućnošću narudžbine',
    suggestedFeatures: 'katalog proizvoda, online narudžbina, dnevna ponuda'
  },
  {
    id: 'automehanicari',
    name: 'Auto servis / Mehaničari',
    searchQueries: ['auto servis', 'automehaničar', 'auto electricar', 'vulkanizer'],
    emailContext: 'auto servis sa pregledom usluga, online zakazivanjem termina i cjenovnikom',
    suggestedFeatures: 'usluge, online zakazivanje, cjenovnik, kontakt'
  },
  {
    id: 'fotografi',
    name: 'Fotografi',
    searchQueries: ['fotograf', 'foto studio', 'photography', 'fotografski studio'],
    emailContext: 'fotografski studio sa portfoliom, paketima usluga i mogućnošću online rezervacije',
    suggestedFeatures: 'portfolio, paketi usluga, online rezervacija, galerija radova'
  },
  {
    id: 'advokati',
    name: 'Advokati / Pravne kancelarije',
    searchQueries: ['advokat', 'advokatska kancelarija', 'pravnik', 'pravna kancelarija'],
    emailContext: 'advokatsku kancelariju sa pregledom oblasti rada, profilima advokata i kontakt formom',
    suggestedFeatures: 'oblasti rada, profili, kontakt forma, blog sa pravnim savjetima'
  },
  {
    id: 'racunovodje',
    name: 'Računovođe / Knjigovodstvo',
    searchQueries: ['računovođa', 'knjigovodstvo', 'računovodstvena agencija'],
    emailContext: 'računovodstvenu agenciju sa pregledom usluga, cijenama i online kontaktom',
    suggestedFeatures: 'usluge, cjenovnik, kontakt, kalkulator poreza'
  },
  {
    id: 'elektricari',
    name: 'Električari / Majstori',
    searchQueries: ['električar', 'vodoinstalater', 'klima servis', 'majstor'],
    emailContext: 'zanatsku radnju sa pregledom usluga, cijenama i mogućnošću online zakazivanja',
    suggestedFeatures: 'usluge, cjenovnik, online zakazivanje, recenzije, galerija radova'
  },
  {
    id: 'prodavnice',
    name: 'Razne prodavnice',
    searchQueries: ['prodavnica', 'butik', 'shop', 'radnja'],
    emailContext: 'prodavnicu sa online katalogom proizvoda, mogućnošću naručivanja i dostavom',
    suggestedFeatures: 'online prodavnica, katalog, narudžbina, dostava'
  },
  {
    id: 'skoleplesne',
    name: 'Škole plesa / Plesni studiji',
    searchQueries: ['škola plesa', 'plesni studio', 'dance school'],
    emailContext: 'školu plesa sa rasporedom časova, informacijama o instruktorima i online prijavom',
    suggestedFeatures: 'raspored, instruktori, online prijava, galerija/video'
  },
  {
    id: 'autoskole',
    name: 'Auto-škole',
    searchQueries: ['auto škola', 'autoškola', 'driving school'],
    emailContext: 'auto-školu sa informacijama o kursevima, cijenama i online prijavom',
    suggestedFeatures: 'kursevi, cijene, online prijava, uspješnost kandidata'
  }
];

const CITIES = {
  'Crna Gora': [
    'Podgorica', 'Nikšić', 'Bijelo Polje', 'Herceg Novi', 
    'Budva', 'Kotor', 'Bar', 'Cetinje', 'Berane', 
    'Ulcinj', 'Tivat', 'Pljevlja', 'Rožaje', 'Danilovgrad'
  ],
  'Srbija': [
    'Beograd', 'Novi Sad', 'Niš', 'Kragujevac', 'Subotica',
    'Zrenjanin', 'Pančevo', 'Čačak', 'Kraljevo', 'Novi Pazar',
    'Smederevo', 'Leskovac', 'Užice', 'Valjevo', 'Vranje',
    'Šabac', 'Kruševac', 'Jagodina', 'Pirot', 'Zaječar'
  ],
  'Bosna i Hercegovina': [
    'Sarajevo', 'Banja Luka', 'Tuzla', 'Zenica', 'Mostar',
    'Bijeljina', 'Brčko', 'Trebinje', 'Doboj', 'Prijedor',
    'Cazin', 'Bihać', 'Travnik', 'Livno', 'Goražde'
  ],
  'Hrvatska': [
    'Zagreb', 'Split', 'Rijeka', 'Osijek', 'Zadar',
    'Dubrovnik', 'Pula', 'Slavonski Brod', 'Karlovac', 'Varaždin',
    'Šibenik', 'Sisak', 'Vinkovci', 'Vukovar', 'Koprivnica'
  ]
};

module.exports = { PROFESSIONS, CITIES };
