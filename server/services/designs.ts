// Starting points the art director picks from. Each one is a real composition rather than a
// mood, because a model asked to "be creative" returns to the same centered hero and three cards.
export interface Design {
    id: string;
    fits: string;
    recipe: string;
}

export const designs: Design[] = [
    {
        id: 'counter', fits: 'food, bakeries, cafes, shops with a price list',
        recipe: `Shop counter. Hero: photo fills the right 60% edge to edge and full height, the name set huge on the left and overlapping the photo by a few characters. Next: the products as a printed price list, name left, dotted leader, price right, grouped under large headings in two uneven columns, with one featured item breaking out as a big photo with its price on a colored disc. Then: hours and address as oversized type, today's row highlighted by script. Finish: order form on a solid color block that touches both screen edges.`,
    },
    {
        id: 'catalogue', fits: 'handmade goods, gifts, fashion, products',
        recipe: `Product catalogue. Hero: a tight grid of product tiles in mixed sizes (one 2x2, others 1x1) filling the screen, the brand name occupying one tile as type on color. Next: filterable products, square photos on tinted grounds that change per item, name and price on one baseline below, no card borders or shadows; hovering swaps the ground color. Then: how an order is made as a horizontal strip that scrolls sideways, each step a photo with one sentence. Finish: a cart or enquiry drawer from the right that lists chosen items and a total.`,
    },
    {
        id: 'broadsheet', fits: 'writers, consultants, news, culture, professional services',
        recipe: `Broadsheet. Hero: headline spanning all 12 columns in a large serif, thin rules above and below, then three columns: a paragraph with a drop cap, a tall photo, a narrow column of key facts. Next: services as full-width rows separated by rules, large name left, description right, the row opening in place on click. Then: one long quote-sized statement from the client's own words at half the screen height. Finish: contact as a letter layout with address block, salutation and form fields sitting on the lines.`,
    },
    {
        id: 'poster', fits: 'events, music, sport, launches, student clubs',
        recipe: `Gig poster. Hero: solid saturated ground, the title stacked in very heavy condensed type filling the width, the date as a second block of equal weight, one shape cropped by the screen edge. Next: schedule as a timetable with times in a fixed left column and tabs for days. Then: alternating full-bleed color bands, each holding one idea at large size, type switching between left and right alignment. Finish: registration on an oversized ticket with a perforated edge drawn in CSS and a live countdown in its stub.`,
    },
    {
        id: 'casefile', fits: 'portfolios, designers, developers, analysts, agencies',
        recipe: `Work first. Hero: no portrait and no greeting; one sentence of large plain type that says what this person does, with key words that reveal a project image on hover, and the first project already visible below it. Next: projects as full-width bands of different heights, each with its own ground color taken from the work, title at large size, role, and the measurable result in one line; clicking opens details in place. Then: experience as a simple two-column table. Finish: email address as the largest thing on the page, with a copy button.`,
    },
    {
        id: 'landscape', fits: 'hotels, travel, real estate, restaurants with a view, weddings',
        recipe: `Wide landscape. Hero: one full-screen photo with a short line of type in a lower corner and a booking bar overlapping the bottom edge into the next section. Next: rooms, places or dishes as pairs, a photo of 7 columns and text of 4, swapping sides and offset vertically so nothing lines up twice. Then: a gallery as a sideways scroller with photos of one height and different widths. Then: location described as distances in a small table. Finish: the booking form beside a tall photo.`,
    },
    {
        id: 'workshop', fits: 'trades, repairs, salons, gyms, local services',
        recipe: `Workshop board. Hero: split in half; left a strong solid color with the promise, the phone number at headline size and one button; right a working photo. Next: services as a bordered grid with shared single lines, no gaps, each cell with a hand-drawn style inline SVG and a from-price. Then: a price or time estimator built from selects that updates a large total as you change it. Then: area covered as a typeset list of place names flowing across the full width. Finish: request form with a time-slot picker of buttons.`,
    },
    {
        id: 'classroom', fits: 'schools, tutors, courses, coaching, non-profits, clinics',
        recipe: `Friendly guide. Hero: large rounded type on a light tinted ground, an illustration built from simple inline SVG shapes related to the subject overlapping the section below. Next: "who is it for" as large selectable buttons that change the text and picture beside them. Then: the program as a vertical path, one line drawn down the page with stops alternating sides. Then: fees or timings in a clear table with the current one highlighted. Finish: questions that open in place, next to a short enquiry form.`,
    },
    {
        id: 'instrument', fits: 'apps, tools, trackers, dashboards, calculators, games',
        recipe: `Working instrument. No marketing hero: the tool itself is the first screen and usable at once, with sensible sample data. A slim top bar with the name, one main figure at very large size, controls grouped by task and results beside them, charts drawn with inline SVG from the real data. Dense, aligned to a strict grid, tabular numbers, one accent color used only for the main action and the current state. Include empty, error and success states, keyboard use, and saving to localStorage.`,
    },
    {
        id: 'nocturne', fits: 'tech, bars, photography, film, gaming, premium products',
        recipe: `Dark room. Hero: near-black ground tinted with the brand hue, one object or photo lit from a single side and larger than the screen, small precise type placed against it. Next: features as a scroll sequence, a sticky visual on one side changing as three or four statements pass on the other. Then: specifications as a two-column table with fine lines. Then: one full-bleed light section, inverted, for contrast. Finish: a single line of large type with the action, and a compact form.`,
    },
];

export const findDesign = (id: unknown) => designs.find((design) => design.id === id);

// Offering a random part of the list keeps two similar requests from getting the same site.
export const offerDesigns = () =>
    [...designs]
        .map((design) => ({ design, order: Math.random() }))
        .sort((a, b) => a.order - b.order)
        .slice(0, 7)
        .map(({ design }) => design);
