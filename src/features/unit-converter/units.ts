/**
 * Unit definitions. Every linear unit is given as its size in the category's
 * SI base unit, using the exact defining value where one exists (the inch is
 * 0.0254 m by the 1959 international yard and pound agreement, the pound
 * 0.45359237 kg, the calorie 4.184 J, the electronvolt 1.602176634e-19 J by
 * the 2019 SI). Temperature is affine and handled separately.
 */

export interface Unit {
  id: string;
  /** Singular name, lower case unless a proper noun. */
  name: string;
  plural: string;
  symbol: string;
  /** Size in the category's base unit. Absent for temperature. */
  factor?: number;
  /** How the factor is defined, for the formula line. */
  def?: string;
}

export interface Category {
  id: string;
  label: string;
  base: string;
  from: string;
  to: string;
  units: Unit[];
}

const u = (id: string, name: string, plural: string, symbol: string, factor: number, def: string): Unit => ({
  id,
  name,
  plural,
  symbol,
  factor,
  def,
});

export const CATEGORIES: Category[] = [
  {
    id: 'length',
    label: 'Length',
    base: 'm',
    from: 'in',
    to: 'cm',
    units: [
      u('nm', 'nanometre', 'nanometres', 'nm', 1e-9, '10⁻⁹ m'),
      u('um', 'micrometre', 'micrometres', 'µm', 1e-6, '10⁻⁶ m'),
      u('mm', 'millimetre', 'millimetres', 'mm', 1e-3, '0.001 m'),
      u('cm', 'centimetre', 'centimetres', 'cm', 1e-2, '0.01 m'),
      u('m', 'metre', 'metres', 'm', 1, 'SI base unit'),
      u('km', 'kilometre', 'kilometres', 'km', 1e3, '1,000 m'),
      u('in', 'inch', 'inches', 'in', 0.0254, '0.0254 m exactly'),
      u('ft', 'foot', 'feet', 'ft', 0.3048, '12 in = 0.3048 m'),
      u('yd', 'yard', 'yards', 'yd', 0.9144, '3 ft = 0.9144 m'),
      u('mi', 'mile', 'miles', 'mi', 1609.344, '1,760 yd = 1,609.344 m'),
      u('nmi', 'nautical mile', 'nautical miles', 'nmi', 1852, '1,852 m exactly'),
      u('au', 'astronomical unit', 'astronomical units', 'au', 149597870700, '149,597,870,700 m (IAU 2012)'),
      u('ly', 'light-year', 'light-years', 'ly', 9460730472580800, 'c × 365.25 days'),
    ],
  },
  {
    id: 'mass',
    label: 'Mass',
    base: 'kg',
    from: 'kg',
    to: 'lb',
    units: [
      u('ug', 'microgram', 'micrograms', 'µg', 1e-9, '10⁻⁹ kg'),
      u('mg', 'milligram', 'milligrams', 'mg', 1e-6, '10⁻⁶ kg'),
      u('g', 'gram', 'grams', 'g', 1e-3, '0.001 kg'),
      u('kg', 'kilogram', 'kilograms', 'kg', 1, 'SI base unit'),
      u('t', 'tonne', 'tonnes', 't', 1e3, '1,000 kg'),
      u('ct', 'carat', 'carats', 'ct', 2e-4, '200 mg'),
      u('oz', 'ounce', 'ounces', 'oz', 0.028349523125, '1/16 lb'),
      u('lb', 'pound', 'pounds', 'lb', 0.45359237, '0.45359237 kg exactly'),
      u('st', 'stone', 'stone', 'st', 6.35029318, '14 lb'),
      u('ozt', 'troy ounce', 'troy ounces', 'oz t', 0.0311034768, '31.1034768 g'),
      u('ton_us', 'short ton (US)', 'short tons (US)', 'ton', 907.18474, '2,000 lb'),
      u('ton_uk', 'long ton (UK)', 'long tons (UK)', 'LT', 1016.0469088, '2,240 lb'),
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    base: 'K',
    from: 'C',
    to: 'F',
    units: [
      { id: 'C', name: 'degree Celsius', plural: 'degrees Celsius', symbol: '°C' },
      { id: 'F', name: 'degree Fahrenheit', plural: 'degrees Fahrenheit', symbol: '°F' },
      { id: 'K', name: 'kelvin', plural: 'kelvins', symbol: 'K' },
      { id: 'R', name: 'degree Rankine', plural: 'degrees Rankine', symbol: '°R' },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    base: 'm3',
    from: 'l',
    to: 'gal_us',
    units: [
      u('ml', 'millilitre', 'millilitres', 'mL', 1e-6, '0.001 L'),
      u('cm3', 'cubic centimetre', 'cubic centimetres', 'cm³', 1e-6, '1 mL'),
      u('l', 'litre', 'litres', 'L', 1e-3, '0.001 m³'),
      u('m3', 'cubic metre', 'cubic metres', 'm³', 1, 'SI unit'),
      u('tsp', 'teaspoon (metric)', 'teaspoons (metric)', 'tsp', 5e-6, '5 mL'),
      u('tbsp', 'tablespoon (metric)', 'tablespoons (metric)', 'tbsp', 1.5e-5, '15 mL'),
      u('tbsp_au', 'tablespoon (Australian)', 'tablespoons (Australian)', 'tbsp', 2e-5, '20 mL'),
      u('cup', 'cup (metric)', 'cups (metric)', 'cup', 2.5e-4, '250 mL'),
      u('tsp_us', 'teaspoon (US)', 'teaspoons (US)', 'tsp', 4.92892159375e-6, '1/6 US fl oz'),
      u('tbsp_us', 'tablespoon (US)', 'tablespoons (US)', 'tbsp', 1.478676478125e-5, '1/2 US fl oz'),
      u('floz_us', 'fluid ounce (US)', 'fluid ounces (US)', 'fl oz', 2.95735295625e-5, '1/128 US gal'),
      u('cup_us', 'cup (US)', 'cups (US)', 'cup', 2.365882365e-4, '8 US fl oz'),
      u('pt_us', 'pint (US)', 'pints (US)', 'pt', 4.73176473e-4, '16 US fl oz'),
      u('qt_us', 'quart (US)', 'quarts (US)', 'qt', 9.46352946e-4, '2 US pt'),
      u('gal_us', 'gallon (US)', 'gallons (US)', 'gal', 3.785411784e-3, '231 in³'),
      u('floz_uk', 'fluid ounce (imperial)', 'fluid ounces (imperial)', 'fl oz', 2.84130625e-5, '1/160 imp gal'),
      u('pt_uk', 'pint (imperial)', 'pints (imperial)', 'pt', 5.6826125e-4, '20 imp fl oz'),
      u('gal_uk', 'gallon (imperial)', 'gallons (imperial)', 'gal', 4.54609e-3, '4.54609 L exactly'),
      u('in3', 'cubic inch', 'cubic inches', 'in³', 1.6387064e-5, '(0.0254 m)³'),
      u('ft3', 'cubic foot', 'cubic feet', 'ft³', 0.028316846592, '(0.3048 m)³'),
    ],
  },
  {
    id: 'area',
    label: 'Area',
    base: 'm2',
    from: 'm2',
    to: 'ft2',
    units: [
      u('mm2', 'square millimetre', 'square millimetres', 'mm²', 1e-6, '10⁻⁶ m²'),
      u('cm2', 'square centimetre', 'square centimetres', 'cm²', 1e-4, '10⁻⁴ m²'),
      u('m2', 'square metre', 'square metres', 'm²', 1, 'SI unit'),
      u('ha', 'hectare', 'hectares', 'ha', 1e4, '10,000 m²'),
      u('km2', 'square kilometre', 'square kilometres', 'km²', 1e6, '100 ha'),
      u('in2', 'square inch', 'square inches', 'in²', 6.4516e-4, '(0.0254 m)²'),
      u('ft2', 'square foot', 'square feet', 'ft²', 0.09290304, '(0.3048 m)²'),
      u('sq', 'square (building)', 'squares (building)', 'sq', 9.290304, '100 ft²'),
      u('yd2', 'square yard', 'square yards', 'yd²', 0.83612736, '9 ft²'),
      u('ac', 'acre', 'acres', 'ac', 4046.8564224, '43,560 ft²'),
      u('mi2', 'square mile', 'square miles', 'mi²', 2589988.110336, '640 ac'),
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    base: 'mps',
    from: 'kph',
    to: 'mph',
    units: [
      u('mps', 'metre per second', 'metres per second', 'm/s', 1, 'SI unit'),
      u('kph', 'kilometre per hour', 'kilometres per hour', 'km/h', 1000 / 3600, '1,000 m ÷ 3,600 s'),
      u('mph', 'mile per hour', 'miles per hour', 'mph', 0.44704, '1,609.344 m ÷ 3,600 s'),
      u('kn', 'knot', 'knots', 'kn', 1852 / 3600, '1 nmi per hour'),
      u('fps', 'foot per second', 'feet per second', 'ft/s', 0.3048, '0.3048 m/s'),
    ],
  },
  {
    id: 'time',
    label: 'Time',
    base: 's',
    from: 'd',
    to: 'h',
    units: [
      u('ns', 'nanosecond', 'nanoseconds', 'ns', 1e-9, '10⁻⁹ s'),
      u('us', 'microsecond', 'microseconds', 'µs', 1e-6, '10⁻⁶ s'),
      u('ms', 'millisecond', 'milliseconds', 'ms', 1e-3, '0.001 s'),
      u('s', 'second', 'seconds', 's', 1, 'SI base unit'),
      u('min', 'minute', 'minutes', 'min', 60, '60 s'),
      u('h', 'hour', 'hours', 'h', 3600, '60 min'),
      u('d', 'day', 'days', 'd', 86400, '24 h'),
      u('wk', 'week', 'weeks', 'wk', 604800, '7 d'),
      u('fn', 'fortnight', 'fortnights', 'fn', 1209600, '14 d'),
      u('mo', 'month (average)', 'months (average)', 'mo', 2629746, '30.436875 d, 1/12 of a Gregorian year'),
      u('yr365', 'year (365 days)', 'years (365 days)', 'yr', 31536000, '365 d'),
      u('yr', 'year (Gregorian average)', 'years (Gregorian average)', 'yr', 31556952, '365.2425 d'),
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    base: 'pa',
    from: 'kpa',
    to: 'psi',
    units: [
      u('pa', 'pascal', 'pascals', 'Pa', 1, 'SI unit, 1 N/m²'),
      u('hpa', 'hectopascal', 'hectopascals', 'hPa', 100, '100 Pa'),
      u('kpa', 'kilopascal', 'kilopascals', 'kPa', 1e3, '1,000 Pa'),
      u('mpa', 'megapascal', 'megapascals', 'MPa', 1e6, '10⁶ Pa'),
      u('mbar', 'millibar', 'millibars', 'mbar', 100, '100 Pa'),
      u('bar', 'bar', 'bars', 'bar', 1e5, '100,000 Pa'),
      u('atm', 'standard atmosphere', 'standard atmospheres', 'atm', 101325, '101,325 Pa exactly'),
      u('psi', 'pound per square inch', 'pounds per square inch', 'psi', (0.45359237 * 9.80665) / 0.00064516, '1 lbf ÷ 1 in²'),
      u('mmhg', 'millimetre of mercury', 'millimetres of mercury', 'mmHg', 133.322387415, '133.322387415 Pa'),
      u('inhg', 'inch of mercury', 'inches of mercury', 'inHg', 3386.388640341, '25.4 mmHg'),
      u('torr', 'torr', 'torr', 'Torr', 101325 / 760, '1/760 atm'),
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    base: 'j',
    from: 'kj',
    to: 'kcal',
    units: [
      u('j', 'joule', 'joules', 'J', 1, 'SI unit, 1 N·m'),
      u('kj', 'kilojoule', 'kilojoules', 'kJ', 1e3, '1,000 J'),
      u('mj', 'megajoule', 'megajoules', 'MJ', 1e6, '10⁶ J'),
      u('cal', 'calorie', 'calories', 'cal', 4.184, '4.184 J (thermochemical)'),
      u('kcal', 'kilocalorie (food Calorie)', 'kilocalories (food Calories)', 'kcal', 4184, '4,184 J'),
      u('wh', 'watt-hour', 'watt-hours', 'Wh', 3600, '3,600 J'),
      u('kwh', 'kilowatt-hour', 'kilowatt-hours', 'kWh', 3.6e6, '3.6 MJ'),
      u('ev', 'electronvolt', 'electronvolts', 'eV', 1.602176634e-19, '1.602176634 × 10⁻¹⁹ J exactly'),
      u('btu', 'British thermal unit', 'British thermal units', 'BTU', 1055.05585262, '1,055.05585262 J (IT)'),
      u('ftlbf', 'foot-pound force', 'foot-pounds force', 'ft·lbf', 0.3048 * 0.45359237 * 9.80665, '0.3048 m × 1 lbf'),
    ],
  },
];

export function getCategory(id: string): Category {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]!;
}

export function getUnit(cat: Category, id: string): Unit {
  return cat.units.find((x) => x.id === id) ?? cat.units[0]!;
}

// -------------------------------------------------------------- temperature

/** Absolute temperature to kelvins. */
function toKelvin(v: number, id: string): number {
  switch (id) {
    case 'C':
      return v + 273.15;
    case 'F':
      return ((v + 459.67) * 5) / 9;
    case 'R':
      return (v * 5) / 9;
    default:
      return v;
  }
}

function fromKelvin(k: number, id: string): number {
  switch (id) {
    case 'C':
      return k - 273.15;
    case 'F':
      return (k * 9) / 5 - 459.67;
    case 'R':
      return (k * 9) / 5;
    default:
      return k;
  }
}

/** Size of one degree, in kelvins: for temperature differences. */
const DEGREE: Record<string, number> = { C: 1, K: 1, F: 5 / 9, R: 5 / 9 };

/**
 * Convert `v` from one unit to another. For temperature, `difference` treats
 * the value as an interval (a change of 10 °C), which has no offset.
 */
export function convert(cat: Category, v: number, from: string, to: string, difference = false): number {
  if (from === to) return v;
  if (cat.id === 'temperature') {
    if (difference) return (v * DEGREE[from]!) / DEGREE[to]!;
    // Every scale goes through kelvins; snap float dust at zero to a clean 0.
    const out = fromKelvin(toKelvin(v, from), to);
    return Math.abs(out) < 1e-9 ? 0 : out;
  }
  const a = getUnit(cat, from).factor!;
  const b = getUnit(cat, to).factor!;
  return (v * a) / b;
}

// ---------------------------------------------------------------- formatting

/**
 * Round to `sf` significant figures and print with digit grouping; very
 * large or very small magnitudes switch to scientific notation (2.5e-7).
 */
export function formatValue(x: number, sf: number): string {
  if (!Number.isFinite(x)) return '–';
  if (x === 0) return '0';
  const abs = Math.abs(x);
  const sci = abs >= 1e12 || abs < 1e-6;
  return new Intl.NumberFormat('en-AU', {
    maximumSignificantDigits: sf,
    notation: sci ? 'scientific' : 'standard',
    useGrouping: true,
  })
    .format(x);
}

/**
 * Parse what people type: "1,250.5", "3e8", "-40", "1/2", "2 3/4", with a
 * proper minus sign accepted. Returns null for anything else.
 */
export function parseValue(raw: string): number | null {
  let s = raw.trim().replace(/[−‒–]/g, '-').replace(/[\s_  ]+/g, ' ');
  if (s === '') return null;
  const mixed = /^([+-]?)(?:(\d+) )?(\d+)\/(\d+)$/.exec(s);
  if (mixed) {
    const sign = mixed[1] === '-' ? -1 : 1;
    const whole = mixed[2] ? Number(mixed[2]) : 0;
    const den = Number(mixed[4]);
    if (den === 0) return null;
    return sign * (whole + Number(mixed[3]) / den);
  }
  s = s.replace(/ /g, '');
  if (s.includes(',')) {
    if (!/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?([eE][+-]?\d+)?$/.test(s)) return null;
    s = s.replace(/,/g, '');
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function unitLabel(x: Unit): string {
  return `${x.name.charAt(0).toUpperCase()}${x.name.slice(1)} (${x.symbol})`;
}

const TEMP_FORMULA: Record<string, string> = {
  'C>F': '°F = °C × 9/5 + 32',
  'F>C': '°C = (°F − 32) × 5/9',
  'C>K': 'K = °C + 273.15',
  'K>C': '°C = K − 273.15',
  'F>K': 'K = (°F + 459.67) × 5/9',
  'K>F': '°F = K × 9/5 − 459.67',
  'C>R': '°R = (°C + 273.15) × 9/5',
  'R>C': '°C = °R × 5/9 − 273.15',
  'F>R': '°R = °F + 459.67',
  'R>F': '°F = °R − 459.67',
  'K>R': '°R = K × 9/5',
  'R>K': 'K = °R × 5/9',
};

/** A headline ("1 inch = 2.54 centimetres") and the rule behind it. */
export function describe(
  cat: Category,
  from: string,
  to: string,
  sf: number,
  difference = false
): { head: string; rule: string } {
  const a = getUnit(cat, from);
  const b = getUnit(cat, to);
  if (from === to) return { head: `Both sides are in ${a.plural}.`, rule: 'Pick a different unit on one side to convert.' };
  if (cat.id === 'temperature') {
    if (difference) {
      const r = convert(cat, 1, from, to, true);
      return {
        head: `A change of 1 ${a.symbol} = a change of ${formatValue(r, sf)} ${b.symbol}`,
        rule: 'For a rise, fall or gap in temperature only the size of the degree matters, so no offset is added.',
      };
    }
    return {
      head: TEMP_FORMULA[`${from}>${to}`] ?? '',
      rule: 'Temperature scales differ in their zero point as well as their degree size, so converting needs an offset as well as a multiplier.',
    };
  }
  const r = convert(cat, 1, from, to);
  const head = `1 ${a.name} = ${formatValue(r, sf)} ${r === 1 ? b.name : b.plural}`;
  let rule = `Multiply by ${formatValue(r, sf)}`;
  if (r < 1) rule += `, which is the same as dividing by ${formatValue(1 / r, sf)}`;
  const clause = (x: Unit) => (x.def!.startsWith('SI') ? `the ${x.name} is the ${x.def}` : `1 ${x.symbol} = ${x.def}`);
  rule += `. By definition ${clause(a)}, and ${clause(b)}.`;
  return { head, rule };
}
