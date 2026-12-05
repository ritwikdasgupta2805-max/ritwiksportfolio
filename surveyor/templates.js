/* Report templates, described as data.
   The same description drives the on-screen form, the PDF export and the Word export,
   so a change here shows up everywhere.

   Cell content ("parts") is a string, a field object, or an array of both.
     F(key, o)       text field (o.w = width in px, o.area = multi-line, o.list = suggestions)
     O(key, 'A/B')   printed options; the chosen one is circled
     K(key)          tick cell: blank / ✓ / —
     P(key, 'A/B')   pick: only the chosen word is printed
*/
(function () {
  const F = (k, o = {}) => ({ f: k, ...o });
  const O = (k, opts) => ({ o: k, opts: opts.split(/\s*\/\s*/), sep: / \/ /.test(opts) ? ' / ' : '/' });
  const K = (k) => ({ k });
  const OC = (k, opts) => ({ ...O(k, opts), circle: true }); // stays as circled options
  const P = (k, opts) => ({ p: k, opts: opts.split('/') });
  const B = (t) => ({ b: t }); // bold static text

  function fy() {
    const d = new Date();
    const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    const p = (n) => String(n % 100).padStart(2, '0');
    return `${p(y)}-${p(y + 1)}`;
  }
  const FY = fy();

  const DECL = [
    'I have inspected the above vehicle with all the fittings and/or fitments of the vehicle in good condition.',
    'The performance of the vehicle was found good and is therefore recommended to cover under relevant insurance policy.',
  ];
  const PREJ = 'This report is issued without prejudice as per findings collected during the inspection of the vehicle.';

  // Header block shared by the three pre-inspection forms
  const head = (title, insurer) => ({
    t: 'table', cols: [52, 48], rows: [
      [{ c: title, span: 2, cls: 'title' }],
      [{ c: ['Report No.: ', F('reportNo', { w: 70 }), '/' + FY] }, { c: ['Date : ', F('reportDate')] }],
      [{ c: ['Insurer / Broker : ', F('insurer', { bold: true, list: 'insurer' })] }, { c: ['Proposer : ', F('proposer')] }],
      [{ c: ['Req. by: ', F('reqBy')] }, { c: ['Address : ', F('address')] }],
    ],
  });

  const tail = (valueRow) => [
    { t: 'table', cols: [100], rows: [[{ c: DECL[0] }], [{ c: DECL[1] }]], cls: 'decl' },
    ...valueRow,
    { t: 'table', cols: [100], rows: [[{ c: ['Comments/Remarks:', F('remarks', { area: true, rows: 2 })] }]] },
    { t: 'text', parts: PREJ, cls: 'prej' },
    { t: 'table', cols: [100], rows: [[{ c: ['IMPRESSION OF CHASSIS NO.: ', B('Digital Photo attached')], cls: 'impr' }]] },
    { t: 'sign', left: 'Sign of Proposer/ Representative', right: 'Insu. Surveyor & Loss Assessor' },
  ];

  const defaultsPre = { reqBy: 'Mr. ', owner: 'MR. ' };

  /* ---------------- Commercial vehicle ---------------- */
  const commercial = {
    id: 'commercial', name: 'Truck / Tanker / Tipper / Bus', kind: 'Pre-inspection · Commercial', theme: 'khaki', art: null, icon: 'commercial', style: 'pre', parent: 'commercial',
    pick: true, noDefault: ['cabin', 'loadBody'],
    defaults: { ...defaultsPre, insurer: 'The New India Assu. Co. Ltd. , Rajnandgaon', recommended: 'YES', rcVerified: 'YES', stepny: 'Average' },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE INSPECTION REPORT', ''),
      { t: 'table', cols: [52, 48], rows: [
        [{ c: 'INSPECTION', span: 2, cls: 'band c' }],
        [{ c: ['Date : ', F('inspDate', { w: 150 }), ' Time : ', F('inspTime')] }, { c: ['Place : ', F('inspPlace')] }],
      ] },
      { t: 'table', cols: [18.5, 32.5, 20.5, 28.5], rows: [
        [{ c: ['Name & address of registered owner: ', F('owner')], span: 4, cls: 'own' }],
        [{ c: 'VEHICLE DETAILS', span: 4, cls: 'band' }],
        ['Vehicle No.', F('vehicleNo'), 'Make/Model/Variant', F('makeModel')],
        ['Chassis No.', F('chassisNo'), 'Type of Body', F('bodyType')],
        ['Engine No.', F('engineNo'), 'Year of Manufacturing', F('mfgYear')],
        ['Date of Registration', F('regDate'), 'Colour', F('colour')],
        ['Fuel Used', F('fuel', { list: 'fuel' }), 'Odometer Reading', F('odometer')],
        [{ c: 'Body Parts', span: 4, cls: 'band u' }],
        ['Cowl/Dash Board', O('cowl', 'Intact/Damaged'), { c: 'Truck / Tanker / Tipper', span: 2, cls: 'band u' }],
        ['Bonnet/Front Grill', O('bonnet', 'Intact/Damaged'), { c: ['Cabin ( ', OC('cabinMat', 'Steel/Wooden'), ')'] }, O('cabin', 'Good/Average/Poor')],
        ['W/S Glass/Glasses', O('wsGlass', 'Intact/Broken'), { c: ['Load Body ( ', OC('loadMat', 'Steel/Wooden'), ')'] }, O('loadBody', 'Good/Average/Poor')],
        ['Bumper', O('bumper', 'Intact/Damaged'), { c: 'Bus Body', span: 2, cls: 'band u' }],
        ['Headlight', O('headlight', 'Intact/Broken'), 'Left Bus Body', O('busLeft', 'Intact/Scratch/Accidental')],
        ['Mud guards', O('mudguards', 'Intact/Damaged'), 'Left Window Glasses', O('busLeftGlass', 'Intact/Broken')],
        ['Chassis Frame', O('chassisFrame', 'Intact/Repaired/Rewelded'), 'Right Bus Body', O('busRight', 'Intact/Scratch/Accidental')],
        ['Fuel tank', O('fuelTank', 'Intact/Repaired/Leaked'), 'Right Window Glasses', O('busRightGlass', 'Intact/Broken')],
        ['Front Shock Absorber', O('frontShock', 'Intact/Broken/NF'), 'Qtr. Glasses (both side)', O('qtrGlass', 'Intact/Broken')],
        ['Rear Shock Absorber', O('rearShock', 'Intact/Broken/NF'), 'Rear Bus Body', O('busRear', 'Intact/Damaged')],
        ['Wheel Rims', O('wheelRims', 'Intact/Cracked/Repaired/Rusted'), 'Back Glasses', O('backGlass', 'Intact/Broken/NF')],
        ['Tyres', O('tyres', 'Good/Average/Poor'), { c: ['Seats (', OC('seatLayout', '2x2 / 3x2'), ')'] }, O('seats', 'Good/Average/Poor')],
        ['Stepny', O('stepny', 'Good/Average/Poor/Not Fitted'), 'Interior', O('interior', 'Good/Average/Damaged')],
        ['FR & Rear Axle', O('axle', 'Intact/Cracked/Repaired/Rusted'), { c: 'Engine & Transmission', span: 2, cls: 'band u' }],
        ['Spring Assy', O('spring', 'Intact/Cracked/Repaired/Rusted'), 'Engine', O('etEngine', 'Good Working Condition/Average/Poor/Not Working')],
        ['Battery', O('battery', 'Good Working Condition/Average/Poor/Not Working'), 'Transmission', O('etTransmission', 'Good Working Condition/Average/Poor/Not Working')],
        [{ c: ['Any Other', F('anyOther', { area: true, rows: 2 })], span: 2, rowspan: 2, cls: 'top' }, 'Suspension', O('etSuspension', 'Good Working Condition/Average/Poor/Not Working')],
        ['Steering System', O('etSteering', 'Good Working Condition/Average/Poor/Not Working')],
      ] },
      ...tail([
        { t: 'table', cols: [100], rows: [[{ c: [B('Value as on date : '), F('value')] }]] },
        { t: 'table', cols: [50, 50], rows: [[
          { c: [{ b: 'Recommended for insurance' }, '   :   ', OC('recommended', 'YES/NO')], cls: 'big' },
          { c: ['R/c Verified', '   :   ', OC('rcVerified', 'YES/NO')] },
        ]] },
      ]),
      { t: 'footer' },
    ],
  };

  /* ---------------- Two wheeler ---------------- */
  const twowheeler = {
    id: 'twowheeler', name: 'Two Wheeler', kind: 'Pre-inspection', theme: 'slate', art: null, icon: 'bike', style: 'pre',
    pick: true,
    defaults: { ...defaultsPre, insurer: 'The New India Assu. Co. Ltd., Rajnandgaon' },
    blocks: [
      { t: 'letterhead' },
      head('TWO WHEELER INSPECTION REPORT', ''),
      { t: 'table', cols: [37, 15, 48], rows: [
        [{ c: 'INSPECTION', span: 3, cls: 'band c' }],
        [{ c: ['Date : ', F('inspDate')] }, { c: ['Time : ', F('inspTime')] }, { c: ['Place : ', F('inspPlace')] }],
      ] },
      { t: 'text', parts: ['Name & address of registered owner: ', F('owner', { line: true })], cls: 'ownline' },
      { t: 'table', cols: [22, 26, 1, 17, 34], cls: 'split', rows: (() => {
        const L = [
          ['H. Lamp/Rim/Cover', 'hLamp', 'Intact/Broken/Dented/NA'],
          ['Front L/s Indicator', 'frontLInd', 'Intact/Broken'],
          ['Front R/s Indicator', 'frontRInd', 'Intact/Broken'],
          ['Front Mudguard/Fender', 'frontMud', 'Intact/Broken/Cracked/Dented'],
          ['Speedometer', 'speedo', 'Intact/Broken/Cracked'],
          ['Handle', 'handle', 'Intact/Bent'],
          ['Lever Clutch/hand Break', 'lever', 'Intact/Broken'],
          ['Front Hub/ Disc Drum', 'frontHub', 'Intact/Damaged/Rusted'],
          ['Front Wheel Rim', 'frontRim', 'Intact/Bent/Rusted'],
          ['Front Shock Up', 'frontShock', 'Intact/Damaged/Jammed'],
          ['Leg Guard', 'legGuard', 'Intact/Damaged/Rusted'],
          ['Cover Shield L/Cover Comp L FR', 'coverL', 'Intact/Cracked/Scratched/Dented'],
          ['Cover Shield R/Cover Comp R FR', 'coverR', 'Intact/Cracked/Scratched/Dented'],
          ['Chassis Frame', 'chassisFrame', 'Intact/Bent'],
          ['Kick Paddle', 'kick', 'Intact/Damaged'],
          ['Rear Wheel Rim', 'rearRim', 'Intact/Bent/Rusted'],
          ['Rear Mudguard', 'rearMud', 'Intact/Broken/Cracked/Dented'],
          ['Rear L Cowl/Cover Comp L Body', 'rearCowlL', 'Intact/Broken/Cracked/Dented/Scratched', 'sm'],
          ['Rear R Cowl/Cover Comp R Body', 'rearCowlR', 'Intact/Broken/Cracked/Dented/Scratched', 'sm'],
          ['Rear Shock up', 'rearShock', 'Intact/Damaged/Jammed'],
          ['Rear Drum/ Disc', 'rearDrum', 'Intact/Damaged/Rusted'],
          ['Tail Lamp', 'tailLamp', 'Intact/Broken'],
          ['Rear L/s Indicator', 'rearLInd', 'Intact/Broken'],
          ['Rear R/s Indicator', 'rearRInd', 'Intact/Broken'],
          ['Seat', 'seat', 'Intact/Damaged/Torn'],
          ['Mirror L/s', 'mirrorL', 'Intact/scratched/Not Fitted'],
          ['Mirror R/s', 'mirrorR', 'Intact/scratched/Not Fitted'],
          ['Tyre', 'tyre', 'Good/Average/Poor'],
        ].map(([l, k, o, sm]) => [{ c: l, cls: 'lab' }, { c: O(k, o), cls: sm || '' }]);
        const hdr = (t) => [{ c: t, span: 2, cls: 'band u' }];
        const opt = (l, k, o) => [{ c: l, cls: 'lab' }, O(k, o)];
        const R = [
          hdr('Vehicle Details'),
          [B('Vehicle No.'), F('vehicleNo')],
          ['Chassis No.', F('chassisNo')],
          ['Engine No.', F('engineNo')],
          ['Make/Model/Variant', F('makeModel')],
          ['Date of Reg.', F('regDate')],
          ['Year of Manufacturing', F('mfgYear')],
          ['Type of Body', F('bodyType', { bold: true })],
          ['Fuel Used', F('fuel', { list: 'fuel' })],
          ['Colour', F('colour')],
          ['Odometer Reading', F('odometer')],
          hdr('M-Cycle'),
          opt('Fuel Tank', 'mcFuelTank', 'Intact/Dented/Scratched'),
          opt('Silencer', 'mcSilencer', 'Intact/Dented/Rusted'),
          opt('Saree Guard', 'mcSaree', 'Intact/Bent/Scratched'),
          opt('Visor', 'mcVisor', 'Intact/Broken/Scratched'),
          opt('Wind Screen', 'mcWind', 'Intact/Broken/Scratched/NF'),
          opt('Spoiler', 'mcSpoiler', 'Intact/Broken/Scratched/NF'),
          hdr('Scooter'),
          opt('Stepny', 'scStepny', 'Intact/Not Fitted'),
          opt('Stepny Bracket', 'scBracket', 'Intact/Damaged/Not Fitted'),
          opt('Rear Footrest', 'scFootrest', 'Intact/Broken/Scratched'),
          opt('Floor Patti', 'scFloor', 'Intact/Dented/Scratched'),
          opt('Visor', 'scVisor', 'Intact/Broken/Scratched'),
          opt('Spoiler', 'scSpoiler', 'Intact/Broken/Scratched/NF'),
          hdr('Break in Insurance'),
          [{ c: OC('breakIn', '<90 Days/>90 Days'), span: 2, cls: 'brk' }],
          [{ c: ['', F('breakNote')], span: 2 }],
          [B('R/c Verified:'), O('rcVerified', 'Yes/No')],
        ];
        // header row of the left table
        const left = [[{ c: 'Body Parts', span: 2, cls: 'band u' }], ...L];
        return left.map((row, i) => [...row, { c: '', cls: 'gap' }, ...R[i]]);
      })() },
      ...tail([
        { t: 'table', cols: [40, 60], rows: [[
          { c: [B('Recommended for insurance:'), '      ', O('recommended', 'YES/NO')], cls: 'big' },
          { c: ['VALUE AS ON DATE: ', F('value')] },
        ]] },
      ]),
      { t: 'footer' },
    ],
  };

  /* ---------------- Motor car ---------------- */
  const car = {
    id: 'car', name: 'Motor Car', kind: 'Pre-inspection', theme: 'sage', art: null, icon: 'car', style: 'pre',
    pick: true,
    defaults: { ...defaultsPre, insurer: 'The New India Assu. Co. Ltd. Rajnandgaon', engineWorking: 'Yes', ac: 'Yes',
      stereo: 'No', powerWindow: 'Yes', seatCovers: 'Yes', centralLock: 'Yes', upholstery: 'Yes', recommended: 'YES', rcVerified: 'YES' },
    blocks: [
      { t: 'letterhead' },
      head('MOTOR CAR INSPECTION REPORT', ''),
      { t: 'table', cols: [100], rows: [
        [{ c: 'INSPECTION', cls: 'band c' }],
        [{ c: ['Date : ', F('inspDate', { w: 150 }), '   Time : ', F('inspTime', { w: 150 }), '   Place : ', F('inspPlace')] }],
        [{ c: ['Name & address of registered owner: ', F('owner')], cls: 'own' }],
      ] },
      { t: 'table', cols: [19.5, 33, 18.5, 29], rows: [
        [{ c: 'Vehicle Particulars', span: 4, cls: 'band c' }],
        [B('Vehicle No.'), F('vehicleNo'), 'Make/Model/Variant', F('makeModel')],
        ['Chassis No.', F('chassisNo'), 'Type of Body', F('bodyType')],
        ['Engine No.', F('engineNo'), 'Year of Manufacturing', F('mfgYear')],
        ['Fuel Used', F('fuel', { list: 'fuel' }), 'Colour', F('colour')],
        ['Date of Registration', F('regDate'), 'Odometer Reading', F('odometer')],
        [{ c: 'Body Parts', cls: 'band' }, { c: 'Description', cls: 'band' }, { c: 'Body Parts', cls: 'band' }, { c: 'Description', cls: 'band' }],
        ...(() => {
          const L = [
            ['Front Bumper', 'frontBumper', 'Intact/Crack/Broken/Scratch'],
            ['Grill', 'grill', 'Intact/Dented/Broken'],
            ['Head Lamp (LT/RT)', 'headLamp', 'Intact/Broken'],
            ['Side Turn Light (LT/RT)', 'sideTurn', 'Intact/Broken'],
            ['Fog Lamp (LT/RT)', 'fogLamp', 'Intact/Broken/N.F'],
            ['Front Grill', 'frontGrill', 'Intact/Pressed'],
            ['Bonnet', 'bonnet', 'Intact/Dented/Scratch'],
            ['Left Apron', 'leftApron', 'Intact/Dented'],
            ['Right Apron', 'rightApron', 'Intact/Dented'],
            ['LT. Front Frender', 'ltFrontFender', 'Intact/Dented/Scratch'],
            ['LT. Front Door', 'ltFrontDoor', 'Intact/Dented/Scratch'],
            ['LT. Rear Door', 'ltRearDoor', 'Intact/Dented/Scratch'],
            ['LT. Pillar', 'ltPillar', 'Intact/Dented/Scratch'],
            ['LT. Running Board', 'ltRunning', 'Intact/Scratch'],
            ['LT. Qtr. Panel', 'ltQtr', 'Intact/Dented/Scratch'],
            ['Dicky', 'dicky', 'Intact/Dented/Scratch'],
            ['Rear Bumper', 'rearBumper', 'Intact/Pressed/Scratch'],
            ['Tail Lamp (LT/RT)', 'tailLamp', 'Intact/Broken'],
            ['RT. Qtr. Panel', 'rtQtr', 'Intact/Dented/Scratch'],
            ['RT. Rear Door', 'rtRearDoor', 'Intact/Dented/Scratch'],
            ['RT. Front Door', 'rtFrontDoor', 'Intact/Dented/Scratch'],
            ['RT. Pillar', 'rtPillar', 'Intact/Dented/Scratch'],
            ['RT. Running Board', 'rtRunning', 'Intact/Scratch'],
            ['RT. Front Frender', 'rtFrontFender', 'Intact/Dented/Scratch'],
          ];
          const hdr = (t) => [{ c: t, span: 2, cls: 'band' }];
          const R = [
            ['Roof', O('roof', 'Intact/Dented/Scratch')],
            ['Floor/Silencer', O('floor', 'Intact/Pressed/Scratch')],
            ['Under Carriage', O('underCarriage', 'Intact/Dented/Scratch')],
            ['Rear View Mirror (L/R)', O('mirror', 'Intact/Broken/Missing')],
            ['Tyre', O('tyre', 'Good/Poor/Average')],
            ['Engine Working', O('engineWorking', 'Yes/No')],
            [{ c: '', span: 2 }],
            hdr('Accessories Electrical'),
            ['Stereo/CD changer', O('stereo', 'Yes/No')],
            ['A/c', O('ac', 'Yes/No')],
            ['Power Window', O('powerWindow', 'Yes/No')],
            hdr('Accessories Non Electrical'),
            ['Seat Covers', O('seatCovers', 'Yes/No')],
            ['Central Lock', O('centralLock', 'Yes/No')],
            ['Upholstery', O('upholstery', 'Yes/No')],
            hdr('Glass'),
            ['Front W.S. Glass', O('frontWs', 'Intact/Scratch/Broken')],
            ['Left Front Door Glass', O('lfGlass', 'Intact/Broken')],
            ['Left Rear Door Glass', O('lrGlass', 'Intact/Broken')],
            ['Right Front Door Glass', O('rfGlass', 'Intact/Broken')],
            ['Right Rear Door Glass', O('rrGlass', 'Intact/Broken')],
            ['Back Glass', O('backGlass', 'Intact/Broken')],
            ['Left Quarter Glass', O('lqGlass', 'Intact/Broken')],
            ['Right Quarter Glass', O('rqGlass', 'Intact/Broken')],
          ];
          return L.map(([l, k, o], i) => [l, O(k, o), ...R[i]]);
        })(),
      ] },
      ...tail([
        { t: 'table', cols: [100], rows: [[{ c: [B('Value as on date : '), F('value')] }]] },
        { t: 'table', cols: [56, 44], rows: [[
          { c: [{ b: 'Recommended for insurance' }, '   :   ', OC('recommended', 'YES/NO')], cls: 'big' },
          { c: [B('R/c Verified'), '   :   ', OC('rcVerified', 'YES/NO')] },
        ]] },
      ]),
      { t: 'footer' },
    ],
  };

  /* ---------------- Valuation report ---------------- */
  const cond = 'cond';
  const lbl = (t) => ({ c: t, cls: 'vl' });
  const colon = { c: ':', cls: 'vc' };
  const full = (label, field) => [lbl(label), colon, { c: field, span: 4, cls: 'vv strong' }];
  const pair = (l1, f1, l2, f2) => [lbl(l1), colon, { c: f1, cls: 'vv' }, lbl(l2), colon, { c: f2, cls: 'vv' }];
  const acc = (rows) => rows.map((r) => r.flatMap(([l, k], gi) => [
    { c: l, cls: 'al' }, { c: ':', cls: 'ac' }, { c: [P(k, 'Yes/No'), gi === 3 ? ',' : ''], cls: 'av' + (gi < 3 ? ' vr' : '') },
  ]));

  const valuation = {
    id: 'valuation', name: 'Valuation Report', kind: 'Valuation', theme: 'plain', art: null, style: 'val',
    defaults: { insurer: 'National Insurance Co. Ltd. , DURG', marketValueNote: '' },
    blocks: [
      { t: 'letterhead' },
      { t: 'text', parts: 'VALUATION  REPORT', cls: 'vtitle' },
      { t: 'table', border: 'none', cols: [60, 40], rows: [[
        { c: [B('Report No : '), { b: FY + '/' }, F('reportNo', { w: 60, bold: true })], cls: 'v13' },
        { c: ['Date : ', F('reportDate', { w: 110 })], cls: 'v13 r' },
      ]] },
      { t: 'text', parts: ['To,   ', F('insurer', { w: 380 })], cls: 'v13' },
      { t: 'text', parts: 'INSPECTION DETAILS:', cls: 'v13 vsec0' },
      { t: 'text', parts: ['Inspection Date & Time : ', F('inspDate', { w: 100 }), ' at ', F('inspTime', { w: 80 }), ', Inspected at : ', F('inspPlace')], cls: 'v13' },
      { t: 'text', parts: 'REGISTRATION DETAILS:', cls: 'vsec' },
      { t: 'table', border: 'none', cls: 'vt', cols: [30, 2, 27, 20, 2, 19], rows: [
        full('Registered Owner & Address', F('regOwner', { bold: true })),
        full('Proposed Owner & Address', F('propOwner', { bold: true })),
        full('Registration No.', F('regNo', { bold: true })),
        full('Engine No.', F('engineNo')),
        full('Chassis  no.', F('chassisNo')),
        pair('Manufacturer', F('manufacturer'), 'Model', F('model')),
        pair('Class of Vehicle', F('vehicleClass'), 'Owner Serial No.', F('ownerSerial')),
        pair('Date of Registration', F('regDate'), 'Colour', F('colour')),
        pair('Month & Year Of Manufacturing', F('mfgYear'), 'Type of Fuel', F('fuel', { list: 'fuel' })),
        pair('Type of Body', F('bodyType'), 'Odometer Reading', F('odometer')),
        pair('Permit Valid upto', F('permitUpto'), 'Fitness Valid upto', F('fitnessUpto')),
        full('Hypothecation Details ( if any)', F('hypothecation')),
      ] },
      { t: 'text', parts: 'CONDITION', cls: 'vsec' },
      { t: 'table', border: 'none', cls: 'vt', cols: [21, 2, 33, 23, 2, 19], rows: [
        pair('Cowl/Cabin  Assy', F('cCabin', { list: cond }), 'Load  Body', F('cLoad', { list: cond })),
        pair('Engine', F('cEngine', { list: cond }), 'Chassis', F('cChassis', { list: cond })),
        pair('Light & Electricals', F('cElec', { list: cond }), 'Suspension', F('cSusp', { list: cond })),
        pair('Battery', ['Make - ', F('cBattery')], 'Paint  ( internal/External)', F('cPaint', { list: cond })),
        pair('Tyres  Details', ['Front - ', F('cTyreF')], '', ['Rear - ', F('cTyreR')]),
      ] },
      { t: 'text', parts: ['Original Records Verified : ', F('origVerified', { w: 120, list: 'yn' })], cls: 'v12' },
      { t: 'text', parts: 'ACCESSORIES FOUND AT THE TIME OF INSPECTION', cls: 'vsub' },
      { t: 'table', border: 'none', cls: 'vacc', cols: [9, 2, 8, 11, 2, 8, 14, 2, 8, 12, 2, 22], rows: acc([
        [['Audio', 'aAudio'], ['Mist Lamp', 'aMist'], ['Power  Steering', 'aPowerSteering'], ['Crash  Guard', 'aCrash']],
        [['Horn', 'aHorn'], ['Upholstery', 'aUphol'], ['Central  locking', 'aCentral'], ['Rear  Wiper', 'aWiper']],
        [['Gas Kit', 'aGas'], ['Demister', 'aDemister'], ['Power  Window', 'aWindow'], ['Sun C/Film', 'aSunFilm']],
        [['Carrier', 'aCarrier'], ['Spioler', 'aSpoiler'], ['Air  Condition', 'aAC'], ['Alloy  Wheel', 'aAlloy']],
      ]) },
      { t: 'text', parts: ['General Overall Condition of the vehicle : ', F('overall', { w: 160, list: cond })], cls: 'v12 vgap' },
      { t: 'text', parts: 'REMARKS :', cls: 'vsub vgap' },
      { t: 'text', parts: ['Insurance Details : ', F('insuranceDetails')], cls: 'v13' },
      { t: 'text', parts: ['Accidents ( If any) : ', F('accidents', { list: 'yn' })], cls: 'v13' },
      { t: 'text', parts: ['Any major repairs undertaken : ', F('majorRepairs', { list: 'yn' })], cls: 'v13' },
      { t: 'text', parts: ['Estimated further life of vehicle : ', F('furtherLife')], cls: 'v13' },
      { t: 'text', parts: ['Estimated expanses involved to take the vehicle to road : ', F('expenses')], cls: 'v13' },
      { t: 'text', parts: ['MARKET VALUE AS ON DATED OF INSPECTION : ', B('Rs. '), F('marketValue', { fit: 90, bold: true, money: true }), B(' ( Rs. '), F('marketWords', { bold: true, fit: 140 }), B(' only)')], cls: 'vmv' },
      { t: 'text', parts: 'THIS MARKET VALUE ASSESSMENT ARE GIVEN FOR THE FINANCIAL PURPOSE AND FOR INSURER`S IDV', cls: 'vmv2' },
      { t: 'vsign' },
      { t: 'footer' },
    ],
  };


  /* ---------- Forms added from his Excel masters ---------- */
  const NIA = 'The New India Assu. Co. Ltd. , RJN';
  const opt = (label, key, opts, cls) => [{ c: label, cls: 'lab' }, cls ? { c: O(key, opts), cls } : O(key, opts)];
  const hdr2 = (t, cls = 'band') => [{ c: t, span: 2, cls }];
  // two side-by-side tables with a small gap, padded to the same height
  function split(L, R) {
    const n = Math.max(L.length, R.length);
    const pad = (a) => { const out = a.slice(); while (out.length < n) out.push([{ c: '', span: 2, cls: 'blank' }]); return out; };
    const l = pad(L), r = pad(R);
    return l.map((row, i) => [...row, { c: '', cls: 'gap' }, ...r[i]]);
  }
  // "Vehicle No. : ____ | Date of Reg. : ____" style block used by the tractor, harvester and mixer sheets
  const kvPairs = (pairs) => ({ t: 'table', cols: [50, 50], cls: 'kv', rows: pairs.map(([l1, f1, l2, f2]) => [
    { c: [l1, F(f1)] }, { c: l2 ? [l2, F(f2)] : '' },
  ]) });
  const inspection3 = { t: 'table', cols: [25, 25, 50], rows: [
    [{ c: 'INSPECTION', span: 3, cls: 'band c' }],
    [{ c: ['Date : ', F('inspDate')] }, { c: ['Time : ', F('inspTime')] }, { c: ['Place : ', F('inspPlace')] }],
  ] };
  const ownerRow = { t: 'table', cols: [100], rows: [[{ c: ['Name & address of registered owner : ', F('owner')], cls: 'own' }]] };
  const valueRows = [
    { t: 'table', cols: [100], rows: [[{ c: [B('Value as on date : '), F('value')] }]] },
    { t: 'table', cols: [50, 50], rows: [[
      { c: [{ b: 'Recommended for insurance' }, '   :   ', O('recommended', 'YES/NO')], cls: 'band big' },
      { c: [B('R/c Verified'), '   :   ', O('rcVerified', 'YES/NO')], cls: 'band' },
    ]] },
  ];
  const vehicleKV = kvPairs([
    ['Vehicle No.   : ', 'vehicleNo', 'Date of Reg.   : ', 'regDate'],
    ['Chassis No.  : ', 'chassisNo', 'Make/Model/Variant   : ', 'makeModel'],
    ['Engine No.    : ', 'engineNo', 'Type of Body   : ', 'bodyType'],
    ['Fuel Used     : ', 'fuel', 'Year of Manufacturing : ', 'mfgYear'],
    ['Colour          : ', 'colour', 'Odometer Reading   : ', 'odometer'],
  ]);
  vehicleKV.rows[3][0].c = ['Fuel Used     : ', F('fuel', { list: 'fuel' })];

  const tractorLeft = (h) => [
    [{ c: 'Body Parts', cls: h }, { c: 'Description', cls: h }],
    opt('Dash Board', 'dash', 'Intact/Damaged'),
    opt('Bonnet/Front Grill', 'bonnet', 'Intact/Damaged'),
    opt('Control panel/Instrument Panel', 'controlPanel', 'Intact/Broken'),
    opt('Bumper', 'bumper', 'Intact/Damaged'),
    opt('Headlight', 'headlight', 'Intact/Broken'),
    opt('Mud guards', 'mudguards', 'Intact/Damaged'),
    hdr2('Truck/Tipper/Bus/Excavator/Crane - NA', h),
    opt('Left Body', 'leftBody', 'Intact/Scratch/Accidental'),
    opt('Left Window Glasses', 'leftGlass', 'Intact/Broken'),
    opt('Right Body', 'rightBody', 'Intact/Scratch/Accidental'),
    opt('Right Window Glasses', 'rightGlass', 'Intact/Broken'),
    opt('Qtr. Glasses (both side)', 'qtrGlass', 'Intact/Broken'),
    opt('Rear Body', 'rearBody', 'Intact/Damaged'),
    opt('Back Glasses', 'backGlass', 'Intact/Broken/NF'),
    opt('Seats (2x2 / 3x2)', 'seats', 'Good/Average/Poor'),
    opt('Interior', 'interior', 'Good/Average/Damaged'),
  ];
  const GWO = 'Good working order/Damaged';
  const tractorRight = (h) => [
    hdr2('Tractor', h),
    opt('I. C. Engine', 'trEngine', GWO, 'sm'),
    opt('Clutch', 'trClutch', GWO, 'sm'),
    opt('Transmission Gears', 'trGears', GWO, 'sm'),
    opt('Differential unit', 'trDiff', GWO, 'sm'),
    opt('Front & Rear Axle', 'trAxle', 'Intact/Damaged'),
    opt('Front & Rear wheels', 'trWheels', 'Intact/Cracked/Repaired/Rusted', 'sm'),
    opt('Tyres', 'tyres', 'Good/Average/Poor'),
    opt('Steering mechanism', 'trSteering', GWO, 'sm'),
    opt('Brakes', 'trBrakes', GWO, 'sm'),
    opt('Hydraulic control & hitch system', 'trHydraulic', GWO, 'sm'),
    opt('Power take-off unit', 'trPto', GWO, 'sm'),
    opt('Tractor pulley', 'trPulley', 'Intact/Damaged'),
    opt('Fuel Tank', 'fuelTank', 'Intact/Damaged'),
    opt('Canopy / Hood', 'canopy', 'Intact/Damaged'),
    [{ c: ['Other', F('anyOther', { area: true, rows: 2 })], span: 2, rowspan: 2, cls: 'top' }],
  ];
  const sectionTable = (L, R) => ({ t: 'table', cols: [24, 24, 1.5, 25.5, 25], cls: 'split', rows: split(L, R) });

  const tractor = {
    id: 'tractor', name: 'Tractor', kind: 'Pre-inspection · Commercial', theme: 'gold', art: null, icon: 'tractor', style: 'pre', parent: 'commercial',
    defaults: { ...defaultsPre, insurer: NIA },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE/ TRACTOR INSPECTION REPORT', ''),
      inspection3, ownerRow, vehicleKV,
      sectionTable(tractorLeft('band'), tractorRight('band')),
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const trolley = {
    id: 'trolley', name: 'Tractor + Trolley', kind: 'Pre-inspection · Commercial', theme: 'gold', art: null, icon: 'trolley', style: 'pre', parent: 'commercial',
    defaults: { ...defaultsPre, insurer: NIA },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE/ TRACTOR INSPECTION REPORT', ''),
      inspection3, ownerRow,
      { t: 'table', cols: [50, 50], cls: 'kv', rows: [
        [{ c: [B('Vehicle No.   : Tractor : '), F('vehicleNo')] }, { c: [B('Vehicle No.   : Trolly   : '), F('trlVehicleNo')] }],
        [{ c: ['Chassis No.  : ', F('chassisNo')] }, { c: ['Chassis No.   : ', F('trlChassisNo')] }],
        [{ c: ['Engine No.    : ', F('engineNo')] }, { c: ['Date of Reg.   : ', F('trlRegDate')] }],
        [{ c: ['Date of Reg. : ', F('regDate')] }, { c: ['Make/Model/Variant   : ', F('trlMakeModel')] }],
        [{ c: ['Make/Model/Variant : ', F('makeModel')] }, { c: ['Type of Body   : ', F('bodyType')] }],
        [{ c: ['Fuel Used     : ', F('fuel', { list: 'fuel' })] }, { c: ['Year of Manufacturing : ', F('mfgYear')] }],
        [{ c: ['Colour          : ', F('colour')] }, { c: ['Odometer Reading   : ', F('odometer')] }],
      ] },
      sectionTable(tractorLeft('band'), tractorRight('band')),
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const truckSection = (h) => [
    hdr2('Truck/ Trailler/Bus', h),
    opt('Cowl/Dashboard', 'cowl', 'Intact/Scratch/Accidental'),
    opt('Right & Left Window Glasses', 'windowGlass', 'Intact/Broken'),
    opt('Right & Left Body', 'body', 'Intact/Scratch/Accidental'),
    opt('Bonnet/Front Grill', 'bonnet', 'Intact/Broken'),
    opt('Bumpers', 'bumpers', 'Intact/Broken'),
    opt('Load Body', 'loadBody', 'Intact/Damaged'),
    opt('Mudguard', 'mudguard', 'Intact/Broken/NF'),
    opt('Seats', 'seats', 'Good/Average/Poor'),
    opt('Interior', 'interior', 'Good/Average/Damaged'),
  ];
  const craneSection = (h) => [
    hdr2('Excavator / Crane', h),
    opt('Engine Outer Body', 'exEngine', 'Intact/Damaged'),
    opt('Boom', 'exBoom', 'Intact/Damaged'),
    opt('Bucket', 'exBucket', 'Intact/Damaged'),
    opt('Cabin', 'exCabin', 'Intact/Damaged'),
    [{ c: ['Any Other', F('anyOther', { area: true, rows: 2 })], span: 2, rowspan: 2, cls: 'top' }],
  ];
  const YN = 'Yes / No';

  const harvester = {
    id: 'harvester', name: 'Harvester', kind: 'Pre-inspection · Commercial', theme: 'grey', icon: 'harvester', style: 'pre', parent: 'commercial',
    defaults: { ...defaultsPre, insurer: NIA },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE (HARVESTER) INSPECTION REPORT', ''),
      inspection3, ownerRow, vehicleKV,
      sectionTable([
        hdr2('Front Show', 'sec'),
        opt('Grain Tank & Feeder House', 'grainTank', 'Intact/Damaged'),
        opt('Threshing Covers', 'threshing', 'Intact/Damaged'),
        opt('Head Lamps', 'headLamps', 'Intact/Broken'),
        opt('Chassis Frame', 'chassisFrame', 'Intact/Repaired/Rewelded', 'sm'),
        opt('Chopper/Spreader', 'chopper', 'Intact/Damaged'),
        opt('Control Meters', 'controlMeters', 'Intact/Damaged'),
        ...truckSection('sec'),
      ], [
        hdr2('Harveter', 'sec'),
        opt('Engine & Gear Box Working', 'hvEngine', YN),
        opt('Hyaudralic System Working', 'hvHydraulic', YN),
        opt('Reel Tine  & Sieves Working', 'hvReel', YN),
        opt('Cutter Blades & Auger Working', 'hvCutter', YN),
        opt('Pulley & Sprockets Working', 'hvPulley', YN),
        opt('Conveyer/Elevator/Working', 'hvConveyor', YN),
        opt('Wheel Rims & Hub', 'wheelRims', 'Intact/Cracked/Repaired/Rusted', 'sm'),
        opt('Tyres', 'tyres', 'Good/Average/Poor'),
        opt('Pre Cleaner', 'preCleaner', 'Intact/Damaged'),
        ...craneSection('sec'),
      ]),
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const mixer = {
    id: 'mixer', name: 'Concrete Mixer', kind: 'Pre-inspection · Commercial', theme: 'grey', icon: 'mixer', style: 'pre', parent: 'commercial',
    defaults: { ...defaultsPre, insurer: NIA, mxDrum: 'OK', mxLiners: 'OK', mxPaint: 'OK' },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE (MIXER MACHINE) INSPECTION REPORT', ''),
      inspection3, ownerRow, vehicleKV,
      sectionTable([
        hdr2('Front Show', 'sec'),
        opt('Cabin', 'cabin', 'Intact/Damaged'),
        opt('Hopper (for loading)', 'hopper', 'Intact/Damaged'),
        opt('Head Lamps', 'headLamps', 'Intact/Broken'),
        opt('Chassis Frame', 'chassisFrame', 'Intact/Repaired/Rewelded', 'sm'),
        opt('Discharge chute', 'chute', 'Intact/Damaged'),
        opt('Control Meters', 'controlMeters', 'Intact/Damaged'),
        ...truckSection('sec'),
      ], [
        hdr2('Concrete Mixure Machine', 'sec bigsec'),
        opt('Engine & Gear Box Working', 'mxEngine', YN),
        opt('Hyaudralic System Working', 'mxHydraulic', YN),
        ['Drum & internal mixing blades', F('mxDrum', { list: 'ok' })],
        ['Liners, Scraper Blades', F('mxLiners', { list: 'ok' })],
        opt('Electrical Controls System Working', 'mxElectrical', YN, 'sm'),
        ['Paint  ( internal/External)', F('mxPaint', { list: 'ok' })],
        opt('Wheel Rims & Hub', 'wheelRims', 'Intact/Cracked/Repaired/Rusted', 'sm'),
        opt('Tyres', 'tyres', 'Good/Average/Poor'),
        opt('Battery Working', 'mxBattery', YN),
        ...craneSection('sec'),
      ]),
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const IBD = 'Intact/Bent/Damaged';
  const excavator = {
    id: 'excavator', name: 'Excavator / Crane / Loader', kind: 'Pre-inspection · Commercial', theme: 'gold', art: null, icon: 'excavator', style: 'pre', parent: 'commercial',
    defaults: { ...defaultsPre, insurer: NIA },
    blocks: [
      { t: 'letterhead' },
      head('COMMERCIAL VEHICLE (Hydraulic Excavator/Crane/Loader) INSPECTION REPORT', ''),
      inspection3,
      { t: 'table', cols: [16, 33, 22, 29], rows: [
        [{ c: ['Name & address of registered owner: ', F('owner')], span: 4, cls: 'own' }],
        [{ c: 'VEHICLE DETAILS', span: 4, cls: 'band' }],
        ['Vehicle No.', F('vehicleNo'), 'Make/Model/Variant', F('makeModel')],
        ['Chassis No.', F('chassisNo'), 'Type of Body', F('bodyType')],
        ['Engine No.', F('engineNo'), 'Year of Manufacturing', F('mfgYear')],
        ['Date of Registration', F('regDate'), 'Colour', F('colour')],
        ['Fuel Used', F('fuel', { list: 'fuel' }), 'Odometer Reading', F('odometer')],
        [{ c: 'Body Parts - Excavator / Crane/Loader', span: 4, cls: 'band u' }],
        ['Cabin', O('cabin', 'Intact/Damaged'), 'Boom', O('boom', IBD)],
        ['Cabin Glasses', O('cabinGlass', 'Intact/Broken/Cracked'), 'Lift Arm/Rocker', O('liftArm', IBD)],
        ['Lamps', O('lamps', 'Intact/Broken'), 'Engine & Transmission', O('engineTrans', GWO)],
        ['Control Panel', O('controlPanel', 'Intact/Damaged'), 'Control Meters', O('controlMeters', GWO)],
        ['Engine Hood', O('engineHood', 'Intact/Damaged'), 'Control Levers', O('controlLevers', GWO)],
        ['Frame/ Chassis', O('frame', IBD), 'Steering System', O('steering', GWO)],
        ['Fuel Tank', O('fuelTank', 'Intact/Damaged'), 'Hydraulic System', O('hydraulic', GWO)],
        ['Track Pads, Chain', O('trackPads', 'Intact/Damaged/NA'), 'Til/Lift/Rocker Cylinder', O('cylinder', GWO)],
        ['Wheel Rims & Tyres', O('wheelRims', 'Intact/Damaged/NA'), { c: 'Swing Drive & Motor - Excavator', cls: 'sm' }, O('swingDrive', GWO)],
        ['Axles', O('axles', IBD), 'Boom Head- Crane', O('boomHead', GWO)],
        ['Bucket/ Loader', O('bucket', 'Intact/Damaged'), 'Hook Block - Crane', O('hookBlock', GWO)],
        [{ c: 'Truck / Tanker / Tipper/Bus', span: 2, cls: 'band u' }, { c: 'Bus Body', span: 2, cls: 'band u' }],
        ['Cowl/Dash Board', F('tkCowl'), 'LH / RH/Rear Bus Body', F('bsBody')],
        ['Bonnet/Front Grill', F('tkBonnet'), 'W S Glass/Back Glass', F('bsGlass')],
        ['Bumper', F('tkBumper'), 'RH/LH Window Glasses', F('bsWindow')],
        ['Headlight', F('tkHeadlight'), 'Seats (2x2 / 3x2)', F('bsSeats')],
        ['Chassis Frame', F('tkChassis'), 'Interior', F('bsInterior')],
        ['Shock Absorber', F('tkShock'), { c: 'Truck / Tanker / Tipper', span: 2, cls: 'band u' }],
        ['Wheel Rims & Tyres', F('tkWheels'), 'Cabin ( Steel/Wooden)', F('tkCabin')],
        ['FR & Rear Axle', F('tkAxle'), 'Load Body ( Steel/Wooden)', F('tkLoadBody')],
        ['Spring Assy', F('tkSpring'), 'W/S Glass/Glasses', O('tkWsGlass', 'Intact/Broken')],
      ] },
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const threeRows = [
    ['Front Show Panel', 'Intact/Dented/Pressed', 'Cabin - Steel', 'Intact/Dented/Pressed/Damaged'],
    ['Front W.S. Glass', 'Intact/Scratch/Broken/Cracked', 'Front Show Panel', 'Intact/Dented/Pressed'],
    ['W S Glass Frame', 'Intact/Dented/Bent/Broken', 'Front W.S. Glass', 'Intact/Scratch/Broken/Cracked'],
    ['Front Grill', 'Intact/Scratch/Broken/Cracked', 'W S Glass Frame', 'Intact/Dented/Bent/Broken'],
    ['FR Mudguard', 'Intact/Bent/Dented/ Broken/Not Fitted', 'Front Grill', 'Intact/Scratch/Broken/Cracked'],
    ['Rear Side Mudguard  (LT/RT)', 'Intact/Bent/Dented/ Broken/Not Fitted', 'FR Mudguard', 'Intact/Bent/Dented/ Broken/Not Fitted'],
    ['Roof/Hood Pipe Frame', 'Intact/Bent/Broken', 'LT Front Door', 'Intact/Dented/Scratch / Not Fitted'],
    ['Roof Panel/Hood Cloth', 'Intact/Bent/Dented/Torn', 'RT Front Door', 'Intact/Dented/Scratch / Not Fitted'],
    ['Three Wheeler Body Floor', 'Intact/Dented/Bent/Broken', 'Door Glass  (LT/RT)', 'Intact/Broken/Not Fitted'],
    ['Front Door (LT/RT)', 'Intact/Dented/Scratch / Not Fitted', 'Cabin Back Panel', 'Intact/Dented/Scratched/Pressed'],
    ['Rear Door (LT/RT)', 'Intact/Dented/Scratch/Not Fitted', 'Seat', 'Intact/Damaged/Torn'],
    ['Rear Side/Qtr. Panel (LT/RT)', 'Intact/Dented/Scratch', 'Side Turn Light (LT/RT)', 'Intact/Broken/Not Fitted'],
    ['Rear Bumper', 'Intact/Bent/Dented/Scratch/Broken/Not Fitted', 'Head Lamp (LT/RT)', 'Intact/Broken/Cracked'],
    ['Back Panel / Door', 'Intact/Dented/Scratched/Pressed', 'Mirror (LT/RT)', 'Intact/Broken/Not Fitted'],
    ['Seat', 'Intact/Damaged/Torn', 'Tail Lamp (LT/RT)', 'Intact/Broken/Not Fitted'],
    ['Side Turn Light (LT/RT)', 'Intact/Broken/Not Fitted', 'Front Fork', 'Intact/Damaged/bent/Broken'],
    ['Head Lamp (LT/RT)', 'Intact/Broken/Cracked', 'Under Carriage', 'Intact/Damaged'],
    ['Tail Lamp (LT/RT)', 'Intact/Broken/Not Fitted', 'Wheels', 'Intact/Damaged/bent/Broken'],
    ['Mirror (LT/RT)', 'Intact/Broken', 'Tyre', 'Good/Poor/Average'],
    ['Front Fork', 'Intact/Damaged/bent/Broken', 'Load Body - Steel', 'Intact/Dented/Pressed/Damaged'],
    ['Under Carriage', 'Intact/Damaged', 'Side Mudguard  (LT/RT)', 'Intact/Bent/Dented/ Broken/Not Fitted'],
    ['Wheels', 'Intact/Damaged/bent/Broken', 'Rear Bumper', 'Intact/Bent/Dented/Scratch/Broken/Not Fitted'],
    ['Tyre', 'Good/Poor/Average', 'Load Body Floor', 'Intact/Dented/Bent/Broken'],
    ['Chassis Frame', 'Intact/bent/Broken', 'Chassis Frame', 'Intact/bent/Broken'],
    ['Engine Working', 'Yes/No', 'Engine Working', 'Yes/No'],
  ];
  const keyOf = (pre, label) => pre + label.replace(/[^A-Za-z]/g, '');
  const smIf = (o) => (o.length > 30 ? 'sm' : '');
  const threewheeler = {
    id: 'threewheeler', name: 'Three Wheeler', kind: 'Pre-inspection', theme: 'green', icon: 'three', style: 'pre',
    pick: true,
    defaults: { ...defaultsPre, insurer: 'The New India Assu. Co. Ltd. Rajnandgaon', recommended: 'YES', rcVerified: 'YES' },
    blocks: [
      { t: 'letterhead' },
      head('THREE WHEELER ( Passenger/Goods) INSPECTION REPORT', ''),
      { t: 'table', cols: [100], rows: [
        [{ c: 'INSPECTION', cls: 'band c' }],
        [{ c: ['Date : ', F('inspDate', { w: 150 }), '   Time : ', F('inspTime', { w: 150 }), '   Place : ', F('inspPlace')] }],
        [{ c: [B('Name & address of registered owner: '), F('owner')], cls: 'own' }],
      ] },
      { t: 'table', cols: [19, 31, 19, 31], cls: 'tw', rows: [
        [{ c: 'Vehicle Particulars', span: 4, cls: 'band c' }],
        [B('Vehicle No.'), F('vehicleNo'), 'Make/Model/Variant', F('makeModel')],
        ['Chassis No.', F('chassisNo'), 'Type of Body', F('bodyType')],
        ['Engine No.', F('engineNo'), 'Year of Manufacturing', F('mfgYear')],
        ['Fuel Used', F('fuel', { list: 'fuel' }), 'Colour', F('colour')],
        ['Date of Registration', F('regDate'), 'Odometer Reading', F('odometer')],
        [{ c: 'THREE WHEELER ( Passenger)', span: 2, cls: 'band' }, { c: 'THREE WHEELER ( Goods)', span: 2, cls: 'band' }],
        [{ c: 'Body Parts', cls: 'band' }, { c: 'Description', cls: 'band' }, { c: 'Body Parts', cls: 'band' }, { c: 'Description', cls: 'band' }],
        ...threeRows.map(([l1, o1, l2, o2]) => [
          { c: l1, cls: 'lab' }, { c: O(keyOf('p', l1), o1), cls: smIf(o1) },
          { c: l2, cls: 'lab' }, { c: O(keyOf('g', l2), o2), cls: smIf(o2) },
        ]),
      ] },
      ...tail(valueRows),
      { t: 'footer' },
    ],
  };

  const LISTS = {
    cond: ['Good', 'Average', 'Poor', 'Good working order', 'O.K.', 'Make - Exide', 'MRF', 'Not Provided', 'NA'],
    yn: ['Yes', 'No', 'Not Provided', 'NA'],
    insurer: ['The New India Assu. Co. Ltd. , Rajnandgaon', 'The Oriental Insu. Co. Ltd. , Rajnandgaon', 'The New India Assu. Co. Ltd. , RJN', 'The Oriental Insu. Co. Ltd. , RJN', 'National Insurance Co. Ltd. , DURG'],
    fuel: ['Diesel', 'Petrol', 'CNG', 'LPG', 'Petrol/CNG', 'Electric'],
    ok: ['OK', 'Not OK'],
  };

  /* New-format forms ("pick"): every choice row holds one answer, pre-filled the way his
     masters are: Intact, Average (tyres, seats, interior), Yes, Good Working Condition. */
  function pickDefaults(t) {
    const skip = new Set(t.noDefault || []);
    const walk = (p) => {
      if (!p) return;
      if (Array.isArray(p)) return p.forEach(walk);
      if (typeof p !== 'object') return;
      if ('c' in p) return walk(p.c);
      if (p.o && !p.circle && !skip.has(p.o) && t.defaults[p.o] === undefined) {
        const pref = ['Intact', 'Good Working Condition', 'Average', 'Yes', 'YES'].find((x) => p.opts.includes(x));
        if (pref) t.defaults[p.o] = pref;
      }
    };
    t.blocks.forEach((b) => { if (b.rows) b.rows.forEach((r) => r.forEach(walk)); if (b.parts) walk(b.parts); });
  }
  [commercial, twowheeler, car, threewheeler].forEach(pickDefaults);
  // one place that decides how a choice is shown: a single answer, or circled options
  window.SV_IS_PICK = (t, p) => !!(t && t.pick && p && p.o && !p.circle);

  window.SV_TEMPLATES = { valuation, commercial, twowheeler, car, threewheeler, tractor, trolley, harvester, mixer, excavator };
  window.SV_LISTS = LISTS;
  window.SV_FY = FY;
})();
