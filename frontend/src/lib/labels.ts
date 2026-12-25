// Centralized Mongolian UI strings. Edit here to change wording site-wide.

export const t = {
  nav: {
    home: 'Нүүр',
    vehicles: 'Машинууд',
    contact: 'Холбоо барих',
  },
  common: {
    noImage: 'Зураг байхгүй',
    viewAll: 'Бүгдийг үзэх',
    loading: 'Уншиж байна...',
    back: 'Буцах',
    downPayment: 'Урьдчилгаа',
    price: 'Үнэ',
    added: 'Оруулсан',
    monthly: 'Сарын төлбөр',
    // Short form for the narrow price tiles on cards, where the full
    // "Сарын төлбөр" wraps onto a second line.
    monthlyShort: 'Сард',
    months: 'сар',
    new: 'Шинэ',
  },
  // Primary calls to action. These appear in the sticky mobile bar, on the
  // detail page and in the contact section.
  cta: {
    call: 'Залгах',
    messenger: 'Мессенжер',
    messengerLong: 'Мессенжерээр бичих',
    bookViewing: 'Үзэх цаг авах',
    browse: 'Машинууд үзэх',
  },
  status: {
    available: 'Зарагдана',
    sold: 'Зарагдсан',
  },
  home: {
    heroSubtitle: 'Чанартай машины өргөн сонголт',
    browseVehicles: 'Машинууд үзэх',
    forSale: 'Зарагдаж буй машинууд',
    featured: 'Онцлох машинууд',
    latest: 'Шинээр нэмэгдсэн',
    noVehicles: 'Одоогоор машин бүртгэгдээгүй байна.',
    about: 'Бидний тухай',
    workingHours: 'Ажиллах цаг',
    testimonials: 'Үйлчлүүлэгчдийн сэтгэгдэл',
    partners: 'Хамтрагч байгууллагууд',
    // Live figure — comes straight from the catalog, never hard-coded.
    inventoryCount: (n: number) => `Одоо ${n} машин сонголттой`,
    allVehicles: 'Бүх машин',
    catalog: 'Каталог',
    trust: 'Итгэл',
    sortedNewestNote: 'Шинээр ирсэн нь эхэндээ',
    viewAllCount: (n: number) => `Бүх ${n} машиныг үзэх`,
  },
  vehicles: {
    title: 'Машинууд',
    resultsCount: (n: number) => `${n} машин олдлоо`,
    noResults: 'Хайлтад тохирох машин олдсонгүй.',
    filters: {
      search: 'Хайх',
      searchPlaceholder: 'Брэнд, модель, тайлбар...',
      brand: 'Брэнд',
      year: 'Үйлдвэрлэсэн он',
      minPrice: 'Доод үнэ',
      maxPrice: 'Дээд үнэ',
      sort: 'Эрэмбэлэх',
      apply: 'Шүүх',
      reset: 'Цэвэрлэх',
      open: 'Шүүлт',
    },
    sortLabel: 'Эрэмбэ',
    sortOptions: {
      newest: 'Шинэ эхэндээ',
      oldest: 'Хуучин эхэндээ',
      price_asc: 'Үнэ: бага → их',
      price_desc: 'Үнэ: их → бага',
      year_desc: 'Он: шинэ → хуучин',
      year_asc: 'Он: хуучин → шинэ',
    },
  },
  detail: {
    specs: 'Үзүүлэлт',
    brand: 'Брэнд',
    model: 'Модель',
    year: 'Үйлдвэрлэсэн он',
    mileage: 'Гүйлт',
    engine: 'Хөдөлгүүр',
    transmission: 'Хайрцаг',
    steering: 'Хүрд',
    drive: 'Хөтлөгч',
    fuel: 'Түлш',
    exteriorColor: 'Гадна өнгө',
    interiorColor: 'Дотор өнгө',
    price: 'Үнэ',
    description: 'Тайлбар',
    video: 'Видео',
    callButton: 'Залгах',
    otherCars: 'Бусад машинууд',
    otherCarsNote: 'Танд тохирох өөр сонголтууд',
    photos: 'Зураг',
    soldTitle: 'Энэ машин зарагдсан байна',
    soldNote: 'Доорх боломжит машинуудаас сонгоно уу.',
  },
  loan: {
    title: 'Сарын төлбөрийн тооцоолуур',
    price: 'Машины үнэ',
    downPayment: 'Урьдчилгаа (%)',
    monthlyRate: 'Сарын хүү',
    term: 'Хугацаа',
    selectTerm: 'Хугацаагаа сонгоно уу',
    months: 'сар',
    perMonth: '/сар',
    downAmount: 'Урьдчилгааны дүн',
    loanAmount: 'Зээлийн дүн',
    monthlyPayment: 'Сарын төлбөр',
    // Equal-payment loan: the same amount every month, start to finish.
    equalNote: 'Сар бүр ижил дүнгээр төлнө',
    totalInterest: 'Нийт хүү',
    downRange: (min: number, max: number) => `${min}–${max}% хооронд сонгоно`,
    betterRateHint: (minDown: number, rate: number) =>
      `Урьдчилгааг ${minDown}% болговол хүү ${rate}% болно`,
    bestRateHint: 'Хамгийн бага хүүтэй',
    rateTableTitle: 'Урьдчилгаанаас хамаарах сарын хүү',
    rateBandFrom: (minDown: number) => `${minDown}%-с дээш`,
    rateBandRange: (from: number, to: number) => `${from}–${to}%`,
    disclaimer:
      'Энэхүү тооцоолол нь зөвхөн ойролцоо дүн бөгөөд албан ёсны санал биш.',
  },
  contact: {
    title: 'Холбоо барих',
    phone: 'Утас',
    email: 'И-мэйл',
    address: 'Хаяг',
    viewMap: 'Газрын зураг дээр харах',
    followUs: 'Биднийг дагаарай',
  },
  footer: {
    quickLinks: 'Холбоосууд',
    rights: 'Бүх эрх хуулиар хамгаалагдсан.',
  },
  lead: {
    title: 'Сонирхож байна уу? Холбогдоё',
    titleVehicle: 'Энэ машины талаар лавлах',
    subtitle: 'Нэр, утсаа үлдээгээрэй — бид удахгүй холбогдоно.',
    name: 'Таны нэр',
    phone: 'Утасны дугаар',
    message: 'Нэмэлт мессеж (заавал биш)',
    submit: 'Хүсэлт илгээх',
    submitting: 'Илгээж байна...',
    success: 'Таны хүсэлт амжилттай илгээгдлээ. Бид удахгүй холбогдоно. Баярлалаа!',
    error: 'Илгээхэд алдаа гарлаа. Дахин оролдоно уу.',
    required: 'Нэр болон утсаа бөглөнө үү.',
  },
  credit: {
    // On the car page, under the price.
    cta: 'Зээл онлайнаар судлуулах',
    zeroDown: 'Урьдчилгаагүй авах',
    zeroDownNote: 'Урьдчилгаагүй авах боломж зээлийн судалгаанаас хамаарна.',
    // No promise in this one any more. The showroom was explicit that
    // whether somebody gets zero down is the economist's sentence to say,
    // and a line under the button saying "find out what down payment you
    // can get" is the website saying it first.
    ctaNote: 'Мэдээллээ үлдээвэл зээлийн эдийн засагч судалгаа хийж, тантай утсаар холбогдоно.',

    // The amount under the price, ours until they change it.
    downLabel: 'Урьдчилгаа',
    downHint: (pct: number) =>
      `Үнийн дүнгийн ${pct}%. Өөрийн боломжоор өөрчилж болно — 0 ч байж болно.`,

    // The second borrower's page, opened by somebody the buyer sent the
    // link to. They have not seen this site before, so it says which car
    // and who asked before it asks them for anything.
    coTitle: 'Хамтран зээлдэгчийн мэдээлэл',
    coWho: (who: string, car: string) =>
      who ? `${who} таныг ${car} машины зээлд хамтран зээлдэгчээр урьсан байна.` : car,
    coIntro:
      'Таныг хамтран зээлдэгчээр урьсан байна. Доорх 3 шалгалтыг дарааллаар нь ' +
      'бөглөнө үү. Таны мэдээлэл зээлийн эдийн засагчид л харагдана.',
    coDead: 'Энэ линк олдсонгүй эсвэл хүчингүй болсон байна.',
    coFilled: 'Энэ линк аль хэдийн бөглөгдсөн байна. Баярлалаа.',

    /**
     * The gated walk, one window at a time.
     *
     * Every sentence a buyer is turned away with is written here by hand.
     * None of it is produced by a model, and none of it says "approved" or
     * anything like it — the showroom's own rule is that the decision is
     * the credit committee's and the only thing said automatically is a
     * refusal on a rule that was stated in advance.
     */
    voice: {
      title: 'Дуугаар тайлбарлах',
      close: 'Хаах',
      first:
        'Та юу хийдэг вэ? Ямар салбарт, ямар албан тушаалтай ажилладаг, орлого тань яаж ордог вэ? Ярина уу.',
      answer: 'Хариулж эхлэх',
      answerMore: 'Үргэлжлүүлэн хариулах',
      done: 'Энэ хэсгийг дуусгах',
      stop: 'Болсон',
      listening: 'Сонсож байна',
      converting: 'Яриаг бичвэр болгож байна...',
      thinking: 'Мэдээллийг цэгцэлж байна...',
      check: 'Таны хэлснийг ингэж бичлээ. Шалгаад, шаардлагатай бол засна уу.',
      accept: 'Энүүгээр оруулах',
      sayMore: 'Нэмж ярих',
      answered: (n: number) => `${n} удаа хариуллаа.`,
      nothingHeard: 'Яриа сонсогдсонгүй. Дахин оролдоно уу.',
      noMic: 'Микрофон ашиглах зөвшөөрөл өгөөгүй байна. Гараараа бичнэ үү.',
      unsupported: 'Таны хөтөч дуу бичихийг дэмжихгүй байна. Гараараа бичнэ үү.',
    },
    gate: {
      title: 'Зээл онлайнаар судлуулах',
      intro:
        'Гурван шалгуурыг дарааллаар шалгана. Алхам бүрийг давсны дараа дараагийн ' +
        'цонх нээгдэнэ.',

      // step 1
      s1Title: 'Таны мэдээлэл',
      s1Hint: 'Эдийн засагч тантай энэ дугаараар холбогдоно.',
      name: 'Овог нэр',
      namePlaceholder: 'Жишээ: Дорж Батбаяр',
      phone: 'Утасны дугаар',
      phonePlaceholder: '9911-2233',
      consent:
        'Зээлийн судалгаанд зориулж миний өгсөн мэдээлэл, баримтыг ашиглахыг зөвшөөрч байна.',
      consentRequired: 'Үргэлжлүүлэхийн тулд зөвшөөрөл өгнө үү.',

      // step 2
      s2Title: 'Зээлийн мэдээллийн сангийн лавлагаа',
      s2Hint:
        'Зээлийн мэдээллийн сангаас лавлагаагаа татаж аваад PDF хэлбэрээр энд оруулна уу. ' +
        'Банкны хугацаа хэтэрсэн, муу ангилалтай зээлтэй бол энэ алхмыг давахгүй.',

      // step 3
      s3Title: 'Зээлжих зэрэглэлийн оноо',
      s3Hint:
        'Зээлжих зэрэглэлийн онооны лавлагааг e-Mongolia-аас аваад PDF хэлбэрээр ' +
        'оруулна уу.',
      scoreTyped: 'Оноогоо гараар бичих',
      scoreTypedHint:
        'Баримтаас оноо уншигдаагүй тохиолдолд ашиглана. Гараар бичсэн оноогоор ' +
        'татгалзахгүй — эдийн засагч өөрөө шалгана.',

      // step 4
      s4Title: 'Ажил эрхлэлт, банкны хуулга',
      s4Hint:
        'Эхний хоёр шалгуурыг даваа. Одоо ямар үйл ажиллагаа эрхэлдэгээ бичээд ' +
        'сүүлийн 6 сарын банкны хуулгаа хавсаргана уу.',
      sector: 'Үйл ажиллагааны чиглэл',
      sectorNone: '— сонгоно уу —',
      activity: 'Юу хийдэг вэ, яаж орлого олдог вэ',
      activityPlaceholder:
        'Жишээ: Хархорин зах дээр хүнсний лангуу түрээслэн ажилладаг. Өдөрт 300-500 ' +
        'мянган төгрөгийн борлуулалттай.',
      activityHint: 'Хоёр, гурван өгүүлбэр бичихэд болно. Дэлгэрэнгүй байх тусмаа дээр.',
      statement: 'Сүүлийн 6 сарын банкны хуулга',
      statementHint:
        'Сүүлийн 6 сарын хуулга. Банк 3 сараар өгдөг тул 2-3 файл хавсаргаж болно.',
      voiceOpen: '🎤 Дуугаар тайлбарлах',
      tenure: 'Ажилласан хугацаа (сар)',
      term: 'Зээлийн хугацаа',
      termNone: '— сонгоогүй —',
      months: (n: number) => `${n} сар`,
      debt: 'Одоо төлж буй зээлийн сарын төлбөр (₮)',
      debtHint: 'Бусад банк, байгууллагад төлж буй нийт дүн. Байхгүй бол 0.',
      addFile: '+ Өөр файл нэмэх',
      removeFile: 'Хасах',

      // files
      choose: 'Файл сонгох',
      chosen: (name: string) => `✓ ${name}`,
      checking: 'Шалгаж байна… 10-20 секунд болно.',
      uploading: 'Байршуулж байна…',
      pdfOnly: 'Зөвхөн PDF оруулна уу.',
      tooBig: (mb: number) => `Файл ${mb}MB-ээс бага байх ёстой.`,
      needFile: 'Файлаа сонгоно уу.',

      // verdicts
      passed: 'Давлаа',
      failedTitle: 'Зээл гарах боломжгүй байна',
      reviewTitle: 'Эдийн засагч шалгана',

      // buttons
      next: 'Үргэлжлүүлэх',
      back: 'Буцах',
      check: 'Шалгуулах',
      submit: 'Хүсэлтээ илгээх',
      sending: 'Илгээж байна…',

      // the end
      doneTitle: 'Хүсэлт хүлээн авлаа',
      doneBody:
        'Зээлийн эдийн засагч таны материалыг судалж, ажлын 1-2 өдөрт тантай утсаар ' +
        'холбогдоно. Эцсийн шийдвэрийг зээлийн хороо гаргана.',
      reference: (ref: string) => `Хүсэлтийн дугаар: ${ref}`,

      /**
       * The same screen when the house rule has been triggered. It does
       * not say the loan needs a co-borrower to be approved — nobody here
       * knows that yet. It says the showroom's rule about a thin down
       * payment, which is a fact about the showroom.
       */
      doneBodyCo:
        'Таны материалыг хүлээн авлаа. Үргэлжлүүлэхийн тулд хамтран зээлдэгчийн ' +
        'мэдээлэл дутуу байна.',
      coNeedTitle: 'Хамтран зээлдэгч нэмэх шаардлагатай',
      coNeedBody: (pct: number, floor: number) =>
        `Таны урьдчилгаа ${pct}% буюу ${floor}%-с доош байгаа тул манай журмаар ` +
        'хамтран зээлдэгч нэмэх шаардлагатай. Доорх линкийг хамтран зээлдэгчдээ ' +
        'илгээнэ үү.',
      coNeedHint:
        'Хамтран зээлдэгч линкээр орж мэдээллээ бөглөсний дараа зээлийн эдийн ' +
        'засагч хоёуланг нь хамтад нь судалж, 24 цагийн дотор тантай холбогдоно.',
      coCopy: 'Линкийг хуулах',
      coCopied: 'Хуулсан',

      // What the second borrower sees when they finish.
      coDoneTitle: 'Мэдээлэл хүлээн авлаа',
      coDoneBody:
        'Зээлийн эдийн засагч үндсэн зээлдэгчтэй хамтад нь судалж, 24 цагийн дотор ' +
        'шийдвэрлэнэ. Эцсийн шийдвэрийг зээлийн хороо гаргана.',

      callUs: 'Утсаар холбогдох',
      privacy:
        'Баримтууд нууцлалтай санд хадгалагдана. Зөвхөн зээлийн эдийн засагч ' +
        'хугацаатай линкээр нээнэ. Регистрийн дугаар асуухгүй.',
      failHelp:
        'Асуух зүйл байвал утсаар холбогдоорой — өөр нөхцөл, эсвэл төлбөрт тань ' +
        'таарах машин байж магадгүй.',
    },

    chat: {
      open: 'Зээлийн туслахтай ярилцах',
      title: 'Зээлийн судалгааны туслах',
      subtitle: 'Хэдэн асуултад хариулахад эдийн засагч тантай холбогдоно.',
      placeholder: 'Хариултаа бичнэ үү…',
      send: 'Илгээх',
      thinking: 'Бичиж байна…',
      failed: 'Түр алдаа гарлаа. Дахин оролдоно уу.',

      attachTitle: 'Дараах гурван файлыг хавсаргана уу',
      docCib: 'Зээлийн мэдээллийн сангийн лавлагаа',
      docScore: 'Зээлжих зэрэглэлийн онооны лавлагаа',
      docStatement: 'Сүүлийн 6 сарын банкны хуулга',
      choose: 'Сонгох',
      uploading: 'Байршуулж байна…',
      attached: '✓ Орлоо',
      badType: 'PDF эсвэл зураг (JPG, PNG) хавсаргана уу.',
      tooBig: (mb: number) => `Файл ${mb}MB-ээс их байна.`,
      privacy:
        'Файлууд нууцлалтай санд хадгалагдана. Зөвхөн зээлийн эдийн засагч хугацаатай ' +
        'линкээр нээнэ.',

      consentText:
        'Зээлийн судалгаа хийх зорилгоор миний өгсөн мэдээлэл, хавсаргасан баримтыг ' +
        'ашиглах, зээлийн мэдээллийн сангаас лавлагаа авахыг зөвшөөрч байна.',

      doneTitle: 'Хүсэлт хүлээн авлаа',
      doneBody:
        'Зээлийн эдийн засагч мэдээллийг тань судлаад утсаар холбогдоно. ' +
        'Лавлах дугаараа хадгалаарай.',
    },

    // The form itself.
    title: 'Зээл онлайнаар судлуулах',
    forVehicle: (name: string) => `${name} — зээлийн урьдчилсан судалгаа`,
    stepOf: (n: number, total: number) => `Алхам ${n} / ${total}`,
    back: 'Буцах',
    next: 'Үргэлжлүүлэх',
    submit: 'Хүсэлт илгээх',
    submitting: 'Илгээж байна...',

    step1: 'Таны мэдээлэл',
    name: 'Таны нэр',
    phone: 'Утасны дугаар',
    consentLabel: 'Мэдээллээ шалгуулахыг зөвшөөрч байна',
    consentText:
      'Би өөрийн нэр, утас, орлогын мэдээлэл болон хавсаргасан банкны хуулга, зээлийн онооны лавлагааг Victory Car болон хамтран ажилладаг банк, санхүүгийн байгууллага зээлийн урьдчилсан судалгаанд ашиглахыг зөвшөөрч байна. Мэдээллийг зөвхөн энэ зорилгоор ашиглана.',
    consentRequired: 'Үргэлжлүүлэхийн тулд зөвшөөрөл өгөх шаардлагатай.',
    noRegistryNote: 'Бид регистрийн дугаар асуухгүй.',

    step2: 'Орлого, ажил эрхлэлт',
    employment: 'Ажил эрхлэлтийн төрөл',
    employmentSalaried: 'Цалинтай ажилтан',
    employmentPublic: 'Төрийн албан хаагч',
    employmentBusiness: 'Өөрийн бизнес',
    employmentFreelance: 'Хувиараа хөдөлмөр эрхлэгч',
    employmentPension: 'Тэтгэвэр',
    employmentOther: 'Бусад',
    tenure: 'Хэдэн сар ажиллаж байгаа вэ?',
    tenureUnit: 'сар',
    income: 'Сарын цэвэр орлого',
    incomeHint: 'Гар дээрээ авдаг дүнгээ бичнэ үү.',
    debt: 'Одоо төлж байгаа зээлийн сарын нийт төлбөр',
    debtHint: 'Бүх зээл, картын төлбөрийн нийлбэр. Байхгүй бол 0.',
    term: 'Хэдэн сараар авах вэ?',
    monthsSuffix: 'сар',

    step3: 'Баримт хавсаргах',
    statement: '6 сарын банкны хуулга (PDF)',
    statementHint: 'Цалин ордог үндсэн дансаа оруулна уу.',
    bank: 'Аль банк вэ?',
    bankOther: 'Бусад банк',
    score: 'Зээлийн онооны лавлагаа',
    scoreHint: 'PDF эсвэл зураг. Хэрэглэгчийн эрхээрээ татаж авна.',
    scoreValue: 'Зээлийн оноогоо бичнэ үү',
    scoreValueHint: 'Мэдэхгүй бол хоосон орхиж болно.',
    pickFile: 'Файл сонгох',
    changeFile: 'Өөр файл сонгох',
    uploading: 'Байршуулж байна...',
    uploaded: 'Орлоо',
    fileTooBig: (mb: number) => `Файл хэт том байна. Дээд тал нь ${mb} MB.`,
    fileWrongType: 'Зөвхөн PDF эсвэл зураг хавсаргана уу.',
    statementRequired: 'Банкны хуулгаа хавсаргана уу.',

    step4: 'Шалгаад илгээх',
    reviewNote: 'Мэдээллээ шалгаад илгээнэ үү.',
    privacyNote:
      'Хавсаргасан файлыг зөвхөн манай эдийн засагч нээж үзнэ. Сайт дээр харагдахгүй, нийтэд нээлттэй биш.',

    // What a customer is told. Nothing here is a decision.
    doneTitle: 'Хүсэлт хүлээн авлаа',
    doneRef: (ref: string) => `Хүсэлтийн дугаар: ${ref}`,
    doneBody:
      'Манай эдийн засагч таны мэдээллийг шалгаад удахгүй холбогдоно. Хүсэлтийн дугаараа санаж байвал лавлахад хялбар.',
    disclaimer:
      'Энэ бол урьдчилсан тооцоо. Эцсийн шийдвэрийг зээлийн хурал гаргана.',

    closed: 'Онлайн зээлийн судалгаа одоогоор хаалттай байна. Утсаар холбогдоно уу.',
    vehicleSold: 'Энэ машин зарагдсан байна.',
    error: 'Илгээхэд алдаа гарлаа. Дахин оролдоно уу.',
    required: 'Талбарыг бөглөнө үү.',
  },
  admin: {
    login: {
      title: 'Админ нэвтрэх',
      email: 'И-мэйл',
      password: 'Нууц үг',
      submit: 'Нэвтрэх',
      submitting: 'Нэвтэрч байна...',
      error: 'Нэвтрэхэд алдаа гарлаа',
    },
    nav: {
      dashboard: 'Хяналтын самбар',
      vehicles: 'Машинууд',
      checklist: 'Тооллого',
      windowCards: 'Цонхны хуудас',
      groupMarketing: 'Групп маркетинг',
      tools: 'Хэрэгсэл',
      leads: 'Хүсэлтүүд',
      credit: 'Зээлийн хүсэлт',
      service: 'Сервис төлбөр',
      gaaliApp: 'Гаалийн апп',
      settings: 'Тохиргоо',
      help: 'Заавар',
      viewSite: 'Сайт харах',
      logout: 'Гарах',
    },
    // The customs helper is a Windows program of our own making, not part
    // of the site. It is handed out here so every desk installs the same copy.
    downloads: {
      title: 'Програм татах',
      subtitle: 'Ажлын компьютер дээр нэг удаа суулгахад хангалттай.',
      gaaliName: 'Гаалийн файл бэлтгэгч',
      gaaliWhat:
        'Японоос ирсэн машины гаалийн мэдүүлэгт хэрэгтэй PDF файлуудыг дарааллаар нь, зөв нэртэйгээр бэлтгэж өгнө.',
      version: 'Хувилбар',
      download: 'Татах',
      installTitle: 'Хэрхэн суулгах',
      steps: [
        '«Татах» дарна — GaaliSetup.exe файл татагдана.',
        'Татсан файл дээр хоёр дарж суулгана.',
        'Суулгаж дуусмагц ажлын дэлгэц дээр «Гаалийн файл бэлтгэгч» шош гарна.',
      ],
      warnTitle: 'Windows анхааруулвал',
      warnBody:
        '«Windows protected your PC» гэж гарвал «More info» → «Run anyway» дарна. Програмыг бид өөрсдөө хийсэн, Microsoft-д бүртгүүлээгүй учраас Windows хараахан танихгүй байна. Вирус биш.',
    },
    // One A4 sheet per car, printed and taped inside its own window.
    windowCards: {
      title: 'Цонхны хуудас',
      subtitle:
        'Машин бүрт нэг A4. Хэвлээд машиныхаа цонхон дээр наана. Шоурүүм дээр ирсэн хүнд хэрэгтэй мэдээлэл л байна.',
      print: 'PDF татах',
      pdfSteps: 'Товч дарахад хэвлэх цонх нээгдэнэ. Тэндээс:',
      pdfStep1: 'Зорилго (Destination) → «PDF болгож хадгалах» сонгох',
      pdfStep2: 'Хадгалах — машин бүр тусдаа хуудастай нэг PDF файл татагдана',
      shape: 'Хэлбэр',
      shapeFull: 'Бүтэн A4',
      shapeTent: 'Майхан (нугалдаг)',
      tentHint:
        'A4-г уртаар нь хоёр хуваан, голоор нь нугалаад машины самбар дээр босгоно. Дээд хагас нь 180° эргүүлсэн тул нугалахад хоёр тал нь зөв уншигдана — нэг тал нь гаднаас, нөгөө тал нь дотор суусан хүнд.',
      withPhoto: 'Зурагтай хэвлэх',
      withPhotoHint: 'Хэрэггүй бол унтраа — бэх их зарцуулна.',
      selectTitle: 'Хэвлэх машинаа сонгох',
      search: 'Дугаар, модель, брэндээр хайх',
      selectHint:
        'Хайгаад тэмдэглэнэ. Хайлтаа цэвэрлэсэн ч тэмдэглэсэн машинууд чинь хэвээрээ үлдэнэ — тэгж нэг нэгээр нь нэмнэ.',
      selectedCount: (n: number) => `${n} сонгосон`,
      willPrintAll: (n: number) => `Бүгд — ${n} хуудас`,
      willPrintSome: (n: number) => `Сонгосон — ${n} хуудас`,
      selectAll: 'Бүгдийг сонгох',
      clearSelection: 'Сонголт цэвэрлэх',
      selectRecent: (days: number) => `Сүүлийн ${days} хоногт нэмэгдсэн`,
      noMatches: 'Хайлтад тохирох машин олдсонгүй.',
      loadError: 'Мэдээлэл татахад алдаа гарлаа.',
      empty: 'Зарагдаж буй машин алга байна.',
      count: (n: number) => `${n} хуудас`,
      price: 'Үнэ',
      down: 'Урьдчилгаа',
      year: 'Он:',
      mileage: 'Гүйлт:',
      monthly: 'Сарын төлбөр',
      months: 'сар',
      noCode: 'Дугааргүй',
    },
    // Printable sheet for walking the lot and reconciling it with the site.
    checklist: {
      title: 'Машины тооллого',
      subtitle:
        'Вэбсайт дээр бүртгэлтэй машинуудыг брэндээр нь жагсаасан хуудас. Хэвлээд талбай дээрээ явж тулгана.',
      intro:
        'Доорх машинууд ВЭБСАЙТ ДЭЭР БАЙГАА. Талбай дээр байгаа боловч энд алга машиныг хамгийн доод хэсэгт бичиж, зургийг нь аваарай.',
      print: 'Хэвлэх / PDF болгож хадгалах',
      printHint:
        'Хэвлэх цонхны "Зорилго" хэсгээс "PDF болгож хадгалах" сонговол файлаар татагдана.',
      includeSold: 'Зарагдсан машинуудыг оруулах',
      blankRows: 'Хоосон мөрийн тоо',
      loadError: 'Мэдээлэл татахад алдаа гарлаа.',
      empty: 'Машин бүртгэгдээгүй байна.',
      printedAt: 'Хэвлэсэн',
      summary: (cars: number, brands: number) => `Нийт ${cars} машин · ${brands} брэнд`,
      brandCount: (n: number) => `${n} машин`,
      colCheck: '✓',
      colCode: 'Дугаар',
      colModel: 'Модель',
      colYear: 'Он',
      colPrice: 'Үнэ (₮)',
      colPhotos: 'Зураг',
      colNote: 'Тэмдэглэл / засвар',
      colBrand: 'Брэнд',
      colPhotoTaken: 'Зураг авав',
      soldTag: 'З/дсан',
      noPhotoWarning: 'Зураггүй',
      missingTitle: 'Жагсаалтад алга — вэбсайт дээр нэмэх машин',
      missingHint: 'Талбай дээр байгаа боловч дээрх жагсаалтад ороогүй машинуудаа бичнэ үү.',
      notesTitle: 'Нэмэлт тэмдэглэл',
    },
    dashboard: {
      title: 'Хяналтын самбар',
      total: 'Нийт машин',
      available: 'Зарагдах',
      sold: 'Зарагдсан',
      featured: 'Онцлох',
      addVehicle: 'Машин нэмэх',
      manage: 'Машинууд удирдах',
      traffic: 'Сайтад зочилсон хүний тоо',
      windowDay: 'Сүүлийн 24 цаг',
      windowWeek: '7 хоног',
      windowMonth: '30 хоног',
      visitors: 'Сайт үзсэн хүмүүс',
      carViews: 'Үзсэн машин',
      topCars: 'Хамгийн их үзсэн машин',
      noTraffic: 'Энэ хугацаанд зочлол бүртгэгдээгүй байна.',
      trafficError: 'Зочлолын мэдээллийг уншиж чадсангүй.',
    },
    leads: {
      title: 'Хүсэлтүүд (лид)',
      empty: 'Одоогоор хүсэлт алга байна.',
      loadError: 'Татахад алдаа гарлаа.',
      colName: 'Нэр',
      colPhone: 'Утас',
      colVehicle: 'Машин',
      colMessage: 'Мессеж',
      colDate: 'Огноо',
      colStatus: 'Төлөв',
      colActions: 'Үйлдэл',
      statusCoWaiting: 'Хамтран зээлдэгч хүлээгдэж байна',
      statusNew: 'Шинэ',
      statusContacted: 'Холбогдсон',
      markContacted: 'Холбогдсон болгох',
      markNew: 'Шинэ болгох',
      delete: 'Устгах',
      confirmDelete: 'Энэ хүсэлтийг устгах уу?',
      filterAll: 'Бүгд',
    },
    vehicles: {
      title: 'Машин удирдах',
      add: 'Машин нэмэх',
      edit: 'Засах',
      delete: 'Устгах',
      confirmDelete: 'Энэ машиныг устгахдаа итгэлтэй байна уу?',
      empty: 'Машин бүртгэгдээгүй байна.',
      loadError: 'Мэдээлэл татахад алдаа гарлаа.',
      filterAll: 'Бүгд',
      allBrands: 'Бүх брэнд',
      allModels: 'Бүх загвар',
      searchPlaceholder: 'Дугаар, модель, брэндээр хайх…   ( / )',
      searchClear: 'Хайлт цэвэрлэх',
      noSearchResults: (q: string) => `«${q}» хайлтад тохирох машин олдсонгүй.`,
      searchInAll: (n: number) => `Бүх төлөвт ${n} олдлоо — харах`,
      markedSold: (name: string) => `${name} — зарагдсан боллоо.`,
      markedAvailable: (name: string) => `${name} — зарагдана боллоо.`,
      undo: 'Буцаах',
      colVehicle: 'Машин',
      colYear: 'Он',
      colPrice: 'Үнэ',
      colStatus: 'Төлөв',
      colAdded: 'Оруулсан',
      colActions: 'Үйлдэл',
      markSold: 'Зарагдсан',
      markAvailable: 'Зарагдах',
      markSoldSelected: 'Сонгосныг зарагдсан болгох',
      selectedCount: 'сонгосон',
      working: 'Гүйцэтгэж байна...',
      poster: 'Постер',
    },
    // Downloadable social/print poster for a single vehicle.
    poster: {
      title: 'Постер татах',
      subtitle: 'Facebook, Instagram-д тавихад бэлэн PNG',
      format: 'Хэмжээ',
      template: 'Загвар',
      templateLeasing: 'Лизинг',
      templateLeasingHint: 'Үнэ, урьдчилгаа, сарын төлбөр',
      templateOffer: 'Урьдчилгаагүй',
      templateOfferHint: 'Зөвхөн он, гүйлт, үнэ',
      bannerLabel: 'Постер дээрх зарлал',
      bannerDefault: 'Урьдчилгаагүй авах боломжтой',
      bannerHint: 'Хямдрал зарлаж байгаа бол энд бичнэ. Хоосон бол зарлал гарахгүй.',
      badgeOffer: 'Хямдрал',
      formatFeed: '4:5 · Пост',
      formatFeedHint: 'Feed дээр хамгийн том харагдана',
      formatReel: '9:16 · Reel / Story',
      formatReelHint: 'Дэлгэц дүүрэн, босоо',
      badge: 'Лизингээр',
      yearChip: 'Он:',
      mileageChip: 'Гүйлт:',
      priceLabel: 'Үнэ',
      yearLabel: 'Он',
      mileageLabel: 'Гүйлт',
      downLabel: 'Урьдчилгаа',
      monthlyLabel: 'Сарын төлбөр',
      photo: 'Зураг',
      term: 'Хугацаа',
      downPercent: 'Урьдчилгаа (%)',
      // Small print on the poster, under the price tiles.
      termNote: (months: number, rate: number) =>
        `Сарын төлбөрийг ${months} сарын лизингээр, сарын ${rate}% хүүгээр бодсон. Сар бүр ижил дүнгээр төлнө.`,
      phone: 'Утас',
      address: 'Хаяг',
      website: 'Вэб хаяг',
      contactHint:
        'Утас нь Тохиргооноос, хаяг нь постерийн үндсэн хаягаас орж ирнэ. Энд засвал зөвхөн постерт нөлөөлнө (админаас гарах хүртэл хадгалагдана).',
      // Explains how the monthly figure was reached.
      calcNote: (rate: number, down: number, interest: string) =>
        `Урьдчилгаа ${down}% → сарын хүү ${rate}%. Тэнцүү төлөлтөөр бодсон, нийт хүү ${interest}.`,
      roundingNote: 'Дүнг ойролцоогоор 1,000₮ хүртэл бүхэлчилсэн.',
      noPhoto: 'Энэ машинд зураг алга — постер зураггүй гарна.',
      download: 'PNG татах',
      preparing: 'Бэлдэж байна...',
      close: 'Хаах',
      error: 'Постер үүсгэхэд алдаа гарлаа. Дахин оролдоно уу.',
    },
    form: {
      addTitle: 'Шинэ машин нэмэх',
      editTitle: 'Машин засах',
      brand: 'Брэнд',
      model: 'Модель',
      year: 'Үйлдвэрлэсэн он',
      price: 'Үнэ (₮)',
      mileage: 'Гүйлт (км)',
      engine: 'Хөдөлгүүр',
      transmission: 'Хайрцаг',
      steering: 'Хүрд',
      drive: 'Хөтлөгч',
      fuel: 'Түлш',
      selectOption: '— Сонгох —',
      exteriorColor: 'Гадна өнгө',
      interiorColor: 'Дотор өнгө',
      description: 'Тайлбар',
      images: 'Зургууд',
      video: 'Видео (заавал биш)',
      status: 'Төлөв',
      featured: 'Онцлох машин болгох',
      downPercent: 'Урьдчилгаа (%)',
      downPercentHint: 'Хоосон бол үндсэн тохиргоог ашиглана',
      downPercentPlaceholder: 'Үндсэн тохиргоо',
      save: 'Хадгалах',
      saving: 'Хадгалж байна...',
      cancel: 'Болих',
      requiredError: 'Брэнд, модель, он, үнэ, гүйлтийг бөглөнө үү.',
    },
    // Ready-made posts for Facebook groups: the car's photos, clean, plus
    // the text that goes with them.
    groupMarketing: {
      title: 'Групп маркетинг',
      subtitle:
        'Групп дээр тавих зар. Машинаа сонгоод зургийг нь татаад, бэлэн текстийг хуулж авна.',
      phone: 'Зар дээр гарах утас',
      phoneHint: 'Энэ хөтөч дээр хадгалагдана. Сайтын үндсэн дугаараас тусдаа.',
      withPrice: 'Үнийг зар дээр бичих',
      branded: 'Усан тэмдэг, хүрээтэй зураг татах',
      brandedHint: 'Сайт дээр харагддаг хувилбар — лого, утасны чип, улаан хүрээтэй.',
      plainHint: 'Лого, хүрээ, усан тэмдэггүй эх зураг татагдана.',
      selectTitle: 'Машин сонгох',
      search: 'Арлын 4 орон эсвэл загвараар хайх',
      selectRecent: (days: number) => `Сүүлийн ${days} хоногт нэмэгдсэн`,
      clearSelection: 'Сонголтыг цэвэрлэх',
      noMatches: 'Тохирох машин олдсонгүй',
      selectHint:
        'Хайгаад чагтална. Хайлтаа цэвэрлэсэн ч чагтлагдсан машин хэвээр үлдэнэ.',
      chosenCount: (n: number) => `${n} машин сонгогдсон`,
      empty: 'Дээрээс машинаа сонгоход зураг болон бэлэн текст нь энд гарч ирнэ.',
      loadError: 'Машины жагсаалтыг уншиж чадсангүй.',
      photos: (n: number) => `Зураг (${n})`,
      downloadAll: 'Бүх зургийг татах',
      downloading: 'Татаж байна...',
      downloadFailed: (n: number) =>
        `${n} зураг татагдсангүй. Зураг дээр нь дарж гараар хадгална уу.`,
      openImage: 'Шинэ цонхонд нээх',
      description: 'Зарын текст',
      copy: 'Хуулах',
      copied: 'Хуулагдлаа ✓',
      copyFailed: 'Хуулж чадсангүй. Текстээ сонгоод Ctrl+C дарна уу.',
      reset: 'Буцаах',
    },
    upload: {
      selectImages: '+ Зураг нэмэх',
      selectVideo: '+ Видео нэмэх',
      uploading: 'Илгээж байна...',
      hint: 'Олон зураг зэрэг сонгож болно. Эхний зураг нүүр зураг болно.',
      reorderHint:
        'Зургийг чирж дарааллыг нь солино. Сонгоод сум товчоор ч зөөж болно.',
      photoPosition: (n: number, total: number) => `${n}-р зураг, нийт ${total}`,
      error: 'Илгээхэд алдаа гарлаа.',
      tooLarge: (mb: string, maxMb: number) =>
        `Файл хэт том байна (${mb} MB). ${maxMb} MB-аас бага байх ёстой — жижигрүүлээд дахин оруулна уу.`,
      serverTooLarge:
        'Файл хэт том байгаа тул сервер хүлээж авсангүй. Жижигрүүлээд дахин оруулна уу.',
    },
    settings: {
      title: 'Сайтын тохиргоо',
      companyName: 'Компанийн нэр',
      logo: 'Лого',
      banner: 'Нүүр баннер',
      contactSection: 'Холбоо барих',
      phone: 'Утас',
      email: 'И-мэйл',
      address: 'Хаяг',
      mapUrl: 'Google Maps линк',
      mapUrlHint: 'Google Maps дээрх байршлынхаа "Share/Хуваалцах" линкийг буулгана.',
      socialSection: 'Сошиал хаягууд',
      facebook: 'Facebook',
      instagram: 'Instagram',
      youtube: 'YouTube',
      trustSection: 'Бидний тухай / Итгэл',
      about: 'Бидний тухай (танилцуулга)',
      workingHours: 'Ажиллах цаг (ж: Даваа–Бямба 09:00–19:00)',
      postPerks: 'Facebook постын давуу тал (мөр бүрт нэг)',
      testimonialsSection: 'Үйлчлүүлэгчдийн сэтгэгдэл',
      testimonialName: 'Нэр',
      testimonialText: 'Сэтгэгдэл',
      addTestimonial: '+ Сэтгэгдэл нэмэх',
      remove: 'Устгах',
      partnersSection: 'Хамтрагчийн лого',
      loanSection: 'Зээлийн тохиргоо',
      minDownPercent: 'Үндсэн урьдчилгаа (%)',
      monthlyInterestRate: 'Сарын хүү (урьдчилгаанаас хамаарна)',
      interestBandsHint: 'Хүүг lib/loan.ts доторх INTEREST_BANDS хүснэгтээс өөрчилнө.',
      termOptions: 'Хугацааны сонголт (сараар)',
      termOptionsHint: 'Таслалаар тусгаарлана. Жишээ: 12, 24, 36',
      imagesSection: 'Зургийн боловсруулалт',
      imagesHint:
        'Шинээр оруулах машины зурагт автоматаар хэрэгжинэ: жижигрүүлж, шахаж, лого + утасны дугаар + хүрээ дарна. Хуучин зургуудад нөлөөлөхгүй.',
      maxWidth: 'Хамгийн их өргөн (px)',
      watermarkEnabled: 'Watermark идэвхжүүлэх',
      watermarkText: 'Зураг дээр бичих текст',
      watermarkTextHint:
        'Хоосон бол холбоо барих утасны дугаарыг ашиглана. Хэмжээ нь зураг бүрийн өргөнд тохируулан автоматаар тодорхойлогдоно.',
      watermarkPosition: 'Логоны байрлал',
      watermarkFont: 'Үсгийн фонт',
      watermarkColor: 'Хүрээ ба текстийн өнгө',
      marksTitle: 'Брэндийн тамганууд',
      marksHint:
        'Шар хүрээ, вэб хаяг дээд дунд, лого зүүн доод, утас баруун доод. Хоосон орхивол тэр тамга гарахгүй.',
      marksFill: 'Брэндийн зургуудыг автоматаар оруулах',
      marksFilling: 'Оруулж байна...',
      marksFilled: 'Орлоо — доор Хадгалах дарна уу',
      rewatermark: 'Хуучин зургуудыг шинэ тамгаар шинэчлэх',
      rewatermarking: 'Шинэчилж байна...',
      rewatermarkHint:
        'Өмнө нь орсон машинууд оруулсан үеийнхээ тамгатай үлддэг. Энэ товч бүгдийг нь одоогийн тамгад оруулна. Зураг дахин ачаалагдахгүй, хэдэн ч удаа дарж болно.',
      rewatermarkConfirm:
        'Бүх машины зургийг одоогийн тамгаар шинэчлэх үү? Эх зураг хэвээрээ үлдэх тул эргүүлж болно.',
      rewatermarkDone: (updated: number, images: number) =>
        `${updated} машин шинэчлэгдлээ (${images} зураг).`,
      marksFillHint:
        'Дизайнаас ирсэн 4 зураг сайтад бэлэн байгаа. Товч дарахад өөрөө орж ирнэ, дараа нь Хадгалах дарна.',
      frameMark: 'Шар хүрээ (зургийн ирмэг дээр)',
      websiteMark: 'Вэб хаягийн тамга (дээд дунд)',
      logoMark: 'Логоны тамга (зүүн доод)',
      phoneMark: 'Утасны тамга (баруун доод)',
      posBottomRight: 'Баруун доод',
      posBottomLeft: 'Зүүн доод',
      posTopRight: 'Баруун дээд',
      posTopLeft: 'Зүүн дээд',
      posCenter: 'Төв',
      save: 'Хадгалах',
      saving: 'Хадгалж байна...',
      saved: 'Амжилттай хадгалагдлаа.',
    },
    credit: {
      title: 'Зээлийн хүсэлтүүд',
      empty: 'Одоогоор хүсэлт алга байна.',
      loadError: 'Татахад алдаа гарлаа.',
      colRef: 'Дугаар',
      colName: 'Нэр',
      colVehicle: 'Машин',
      colIncome: 'Орлого',
      colDate: 'Огноо',
      colStatus: 'Төлөв',
      all: 'Бүгд',

      statusCoWaiting: 'Хамтран зээлдэгч хүлээгдэж байна',
      statusNew: 'Шинэ',
      statusReviewing: 'Шалгаж байна',
      statusNeedsDocuments: 'Нэмэлт материал хэрэгтэй',
      statusInCommittee: 'Хуралд орсон',
      statusApproved: 'Боломжтой',
      statusDeclined: 'Боломжгүй',
      statusContracted: 'Гэрээ хийсэн',

      analysisPending: 'Шинжилгээ хүлээгдэж байна',
      analysisRunning: 'Шинжилж байна',
      analysisDone: 'Шинжилгээ дууссан',
      analysisFailed: 'Шинжилгээ амжилтгүй',
      analysisManual: 'Гараар шалгана',

      // The detail page.
      applicant: 'Хүсэлт гаргагч',
      vehicle: 'Машин',
      declaredTitle: 'Мэдүүлсэн мэдээлэл',
      employment: 'Ажил эрхлэлт',
      tenure: 'Ажилласан хугацаа',
      income: 'Сарын орлого',
      debt: 'Сарын зээлийн төлбөр',
      term: 'Хүссэн хугацаа',
      score: 'Мэдүүлсэн оноо',
      wantsZeroDown: 'Урьдчилгаагүй авахыг хүссэн',
      yes: 'Тийм',
      no: 'Үгүй',

      stTitle: 'ХУУЛГЫН ШИНЖИЛГЭЭ',
    stRun: 'Хуулга шинжлэх',
    stRunning: 'Уншиж байна…',
    stAgain: 'Дахин шинжлэх',
    stPeriod: 'Хугацаа',
    stMonths: (n: number) => `${n} сар`,
    stRows: (n: number) => `${n.toLocaleString('en-US').replace(/,/g, ' ')} гүйлгээ`,
    stIn: 'Нийт орлого',
    stOut: 'Нийт зарлага',
    stSalary: 'Цалин',
    stSalaryMonthly: 'Сарын цалин',
    stLoanOut: 'Зээлийн олголт',
    stLoanOutNote: 'Орлогод тооцохгүй',
    stLoanPay: 'Зээлийн төлбөр',
    stOwn: 'Өөрийн шилжүүлэг',
    stOther: 'Тодорхойгүй орлого',
    stOtherNote: (n: number) => `${n} гүйлгээ — эндээс асуух зүйл олдоно`,
    stBiggest: 'Хамгийн том тодорхойгүй орлогууд',
    stAgrees: 'Нийлбэр банкны хуулгатай таарч байна.',
    stDisagrees: 'Нийлбэр банкны дүнтэй таарахгүй байна. Файлыг өөрөө шалгана уу.',
    stUnreadable: (n: string, why: string) => `${n} — ${why}`,
    stGeneric:
      'Энэ хуулга Хаан банкны хэлбэр биш тул ерөнхий уншилтаар уншсан: дүн бүрийг мөр бүрийн үлдэгдлээр тулгасан ч банкны хэвлэсэн нийт дүнтэй харьцуулаагүй.',
    stWhy: 'Яагаад уншигдаагүй:',

    // The second borrower, on the economist's page.
    coTitle: 'Хамтран зээлдэгч',
    coWaiting: 'Линк илгээсэн. Хамтран зээлдэгч хараахан бөглөөгүй байна.',
    coWaitingSince: (when: string) => `Урьсан: ${when}`,
    coFilledAt: (when: string) => `Бөглөсөн: ${when}`,
    coName: 'Нэр',
    coPhone: 'Утас',
    coSector: 'Үйл ажиллагааны чиглэл',
    coActivity: 'Үйл ажиллагаа',
    coTenure: 'Ажилласан хугацаа',
    coIncome: 'Сарын орлого',
    coDebt: 'Зээлийн төлбөр',
    coScore: 'Зээлжих зэрэглэлийн оноо',
    coDocs: 'Хамтран зээлдэгчийн баримт',
    coLink: 'Хамтран зээлдэгчийн линк',
    coLinkHint: 'Энэ линкийг хамтран зээлдэгчид дахин илгээж болно.',
    coBoth: 'Зээлийг хоёуланд нь тулгуурлан үзнэ. Шийдвэрийг үндсэн зээлдэгчид мэдэгдэнэ.',
    downPayment: 'Урьдчилгаа',
    stOpinion: 'Загварын дүгнэлт',
    stPinSalary: 'Сонгосныг цалин болгох',
    stUnpin: 'Буцаах',
    stPinned: 'Цалин гэж тэмдэглэсэн',
    stPinnedBy: (who: string, when: string) =>
      who ? `${who} · ${when}` : when,
    stPinHint: 'Ижил утгатай бүх гүйлгээ хамт шилжинэ.',
    stPinning: 'Дахин бодож байна…',
    stNotes: 'Уншилт',
    stWatch: 'Анхаарах',
    stUnclear: 'Тодруулах',
    stOpinionOff:
      'Загварын дүгнэлт идэвхгүй байна. OPENAI_API_KEY тохируулаагүй байна.',
    stOpinionFailed: (why: string) => `Загвар хариу өгсөнгүй: ${why}`,
    stNone: 'Нэг ч хуулгыг уншиж чадсангүй. Файлуудыг өөрөө нээж үзнэ үү.',
    stFailed: 'Шинжилгээ хийхэд алдаа гарлаа.',
    documentsTitle: 'Хавсаргасан баримт',
      docStatement: 'Банкны хуулга',
      docScore: 'Зээлийн онооны лавлагаа',
      docCib: 'Зээлийн мэдээллийн сангийн лавлагаа',
      autoTitle: 'Автомат уншилт',
      autoCib: 'Зээлийн мэдээллийн сан',
      autoScore: 'Зээлжих зэрэглэлийн оноо',
      autoCreditor: 'Зээлдүүлэгч',
      autoClass: 'Ангилал',
      autoAmount: 'Үлдэгдэл',
      autoState: 'Төлөв',
      autoClosed: 'Хаагдсан',
      autoOpen: 'Нээлттэй',
      autoOverdue: 'Хугацаа хэтэрсэн',
      autoOverdueDays: (d: number) => `${d} хоног хэтэрсэн`,
      autoDeclared: 'Гараар бичсэн',
      autoTotal: 'Нийт зээл',
      autoNoBad: 'Хэвийн бус ангилалтай, төлөгдөөгүй зээл илрээгүй.',
      autoBadTitle: 'Хэвийн бус ангилалтай зээл',
      autoAllLoans: (n: number) => `Бүх ${n} зээлийг харах`,
      noDocuments: 'Баримт хавсаргаагүй байна.',
      open: 'Нээх',
      purgeAt: (date: string) => `${date}-нд автоматаар устна`,

      assessmentTitle: 'Тооцоо',
      noAssessment:
        'Автомат тооцоо хийгдээгүй байна. Та мэдээллийг өөрөө шалгаж, үйлчлүүлэгчтэй ярина уу.',
      warningsTitle: 'Анхааруулга',

      reviewTitle: 'Шалгалтын дараалал',
      reviewHidden:
        'Энэ бүхнийг үйлчлүүлэгч харахгүй. Хадгалагдахгүй, бодлого өөрчлөхөд дахин бодогдоно.',
      gateCib: 'Зээлийн мэдээллийн сангийн лавлагаа',
      gateScore: 'Зээлжих зэрэглэлийн оноо',
      gateIncome: 'Орлого, өрийн харьцаа',
      gateVehicle: 'Машины үнэлгээ, урьдчилгаа',
      gatePending: 'Хүлээгдэж байна',
      gatePass: 'Тэнцсэн',
      gateFail: 'Тэнцээгүй',
      gateReview: 'Шалгах',
      gateSkipped: 'Өмнөх шат тэнцээгүй тул шалгаагүй',

      previewDown: 'Урьдчилгаа',
      previewLoan: 'Зээлийн дүн',
      previewMonthly: 'Сарын төлбөр',
      previewCeiling: 'Төлж чадах дээд хэмжээ',
      previewTier: 'Онооны шатлал',
      previewZeroDown: 'Урьдчилгаагүй',
      previewAgainst: (value: string) => `${value} үнэлгээн дээр бодсон`,
      previewFromRatio: (p: number) => `Тооцоогоор ${p}%`,
      previewFromTier: (p: number) => `Шатлалаар ${p}%`,
      previewOverCap: (cap: number, price: string) =>
        `Урьдчилгаа дээд хязгаар (${cap}%)-аас давж байна. Үйлчлүүлэгчид хувь хэлэхгүй — холбогдож ярина. Ойролцоогоор ${price} хүртэлх машин тохирно.`,
      previewTerms: (months: number, rate: number) => `${months} сар · сарын ${rate}% хүү`,
      previewDeclared: 'Мэдүүлсэн тоон дээр бодсон. Банкны хуулгаар баталгаажаагүй.',

      viaChat: '· чатаар',
      transcriptTitle: 'Чатын яриа',
      transcriptHint: 'Үйлчлүүлэгчийн өөрийн үгээр. Товчилж, засварлаагүй.',
      assistantTitle: 'AI шинжээч',
      assistantHint: 'Хийлгэх ажлаа тайлбарлаад туршиж үзээрэй.',
      assistantPlaceholder:
        'Жишээ: "Хуулгын орлогын мөрүүдийг ангилаад өг" эсвэл мөрүүдээ хуулж тавь. ' +
        'Хоосон орхивол ерөнхий дүгнэлт бичнэ.',
      assistantStart: 'Дүгнэлт гаргах',
      assistantAsk: 'Асуух',
      assistantWorking: 'Уншиж байна…',
      assistantClear: 'Тэмдэглэл цэвэрлэх',
      assistantFailed: 'Алдаа гарлаа. Дахин оролдоно уу.',
      assistantWho: 'Шинжээч',
      economistWho: 'Та',
      underwritingTitle: 'Эдийн засагчийн бүртгэл',
      underwritingHint: 'Лавлагаа, оноог та өөрөө аваад энд бүртгэнэ. Үйлчлүүлэгч оруулахгүй.',
      cibPulled: 'Зээлийн мэдээллийн сангийн лавлагаа авсан',
      cibHasBadLoans: 'Төлөгдөөгүй, хугацаа хэтэрсэн муу ангилалтай зээлтэй',
      cibTelecomOnly: 'Гэхдээ зөвхөн гар утас, холбооны зээл',
      cibTelecomHint: 'Чагталбал энэ лавлагаа саад болохгүй.',
      cibNote: 'Лавлагааны тэмдэглэл',
      creditorsLabel: 'Муу ангилалтай зээлийг хэн өгсөн бэ',
      creditorsPlaceholder: 'Хаан банк\nЮнител',
      creditorsHint:
        'Нэг мөрөнд нэг. Банк бол шалгалт тэндээ зогсоно, гар утас, холбоо бол ' +
        'үргэлжилнэ. Танихгүй нэр байвал эдийн засагч шалгана гэж гарна.',
      sectorNone: '— сонгоогүй —',
      scoreLabel: 'Зээлжих зэрэглэлийн оноо',
      scoreHint: (min: number) => `${min}-аас дээш байвал үргэлжилнэ.`,
      businessSector: 'Ямар үйл ажиллагаа эрхэлдэг вэ?',
      businessSectorHint: 'Чатаар ярилцсанаар нь бичнэ. Хуулгыг салбарын мэдээлэлтэй тулгахад хэрэглэнэ.',
      businessNote: 'Үйл ажиллагааны тэмдэглэл',
      valuationLabel: 'Машины үнэлгээ',
      valuationHint: 'Хоосон бол зарын үнээр бодно.',

      consentTitle: 'Зөвшөөрөл',
      consentGivenAt: (date: string) => `${date}-нд зөвшөөрсөн`,

      noteTitle: 'Эдийн засагчийн тэмдэглэл',
      notePlaceholder: 'Үйлчлүүлэгчид харагдахгүй. Зөвхөн дотоод тэмдэглэл.',
      historyTitle: 'Өөрчлөлтийн түүх',
      decisionNote:
        'Шийдвэрийг зөвхөн хүн оруулна. Систем зээл батлахгүй, татгалзахгүй.',

      save: 'Хадгалах',
      saving: 'Хадгалж байна...',
      saved: 'Хадгалагдлаа.',
      remove: 'Устгах',
      confirmDelete:
        'Энэ хүсэлтийг устгах уу? Хавсаргасан хуулга, лавлагаа хамт устана. Буцаах боломжгүй.',
      backToList: '← Жагсаалт руу',
      notFound: 'Хүсэлт олдсонгүй.',
    },
    creditPolicy: {
      title: 'Зээлийн бодлого',
      intro:
        'Онлайн зээлийн судалгаа энэ утгуудаар тооцоо хийнэ. Бөглөөгүй бол тооцоо хийхгүй, хүсэлт шууд эдийн засагчид очно.',
      enabled: 'Онлайн зээлийн судалгааг нээх',
      enabledHint:
        'Унтраавал машины хуудсан дээрх товч харагдахгүй, шинэ хүсэлт хүлээж авахгүй.',
      dtiLimit: 'Орлогын хэдэн хувийг зээлийн төлбөрт тооцох вэ?',
      dtiLimitHint: 'Жишээ нь 45 гэвэл сарын орлогын 45% хүртэл.',
      monthlyRate: 'Сарын хүү (%)',
      termMonths: 'Тооцоонд ашиглах хугацаа (сар)',
      maxDownPercent: 'Урьдчилгааны дээд хязгаар (%)',
      maxDownPercentHint:
        'Үүнээс дээш гарвал үйлчлүүлэгчид хувь хэлэхгүй, эдийн засагч холбогдоно.',
      minScore: 'Зээлжих зэрэглэлийн онооны доод хязгаар',
      minScoreHint:
        'Үүнээс доош бол шалгалт тэндээ зогсоно. Банкны хуулга ч уншигдахгүй.',
      coBorrowerBelow: 'Хамтран зээлдэгч шаардах хязгаар',
      coBorrowerBelowHint:
        'Урьдчилгаа үнийн дүнгийн энэ хувиас доош байвал хамтран зээлдэгч заавал ' +
        'нэмнэ. Манай журам. 0 бол шаардахгүй.',
      retentionDays: 'Хавсаргасан файлыг хэдэн хоног хадгалах вэ?',
      retentionDaysHint: 'Хугацаа дуусахад файл автоматаар устна.',
      tiersTitle: 'Зээлийн онооны шатлал',
      tiersHint:
        'Оноо бүрийн хамгийн бага урьдчилгаа. Эцсийн урьдчилгаа нь тооцоолсон дүн болон энэ хоёрын их нь байна.',
      tierMinScore: 'Хамгийн бага оноо',
      tierLabel: 'Нэр',
      tierMinDown: 'Хамгийн бага урьдчилгаа (%)',
      addTier: 'Шатлал нэмэх',
      removeTier: 'Хасах',
      noTiers: 'Шатлал оруулаагүй байна.',
      incomplete:
        'Дутуу талбар байна. Бүгдийг бөглөтөл автомат тооцоо ажиллахгүй.',
      complete: 'Бүх утга бөглөгдсөн. Автомат тооцоо ажиллана.',
    },
  },
};
