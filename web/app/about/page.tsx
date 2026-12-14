export const metadata = { title: "About the data | Future Jobs" };

export default function About() {
  return (
    <article>
      <h1>What these numbers can and can’t tell you.</h1>
      <p>Independent project, not affiliated with or endorsed by the World Economic Forum.</p>
      <h2>Limitations</h2>
      <ul>
        <li>Growth figures are what surveyed employers expect. They are not measured outcomes.</li>
        <li>The three reports use different samples and overlapping periods (2023–2027, 2025–2030, 2027–2032).</li>
        <li>Most per-role values are estimated from chart shapes. Only values a report prints in its text are marked printed.</li>
        <li>Matching roles across reports and to O*NET occupations is a judgment, not an official crosswalk.</li>
        <li>O*NET is based on the US labor market.</li>
      </ul>
      <h2>How the label is decided</h2>
      <p>
        A role is <strong>mixed</strong> when the reports disagree on direction, when one expects almost no change
        (within 1 point of zero), or when values in the same direction differ by more than 20 points. About three in
        four roles listed in all three reports differ by less than that. With one value or none, it is{" "}
        <strong>insufficient data</strong>. Otherwise it is consistently rising or declining.
      </p>
      <h2>How moves are suggested</h2>
      <p>
        Up to three consistently rising roles whose occupation O*NET lists as related. A skill or knowledge area is
        “needed more” when it is rated at least 3 of 5 there and at least half a point higher than in your occupation.
      </p>
      <h2>Sources</h2>
      <p>
        Role and skill figures: World Economic Forum, Future of Jobs Reports 2023, 2025 and 2027. Each value shows its
        report year and page number.
      </p>
      <p>
        <strong>We have materially transformed this data.</strong> Per-role values that a report does not print were
        measured from its charts and are marked estimated. Roles are matched across the three reports and to O*NET
        occupations by our own judgment. The consistency labels, suggested moves and the areas of the skills map are
        our own analysis. The World Economic Forum has not reviewed or endorsed any of it.
      </p>
      <p>
        This site includes information from the{" "}
        <a href="https://www.onetcenter.org/database.html">O*NET 31.0 Database</a> by the U.S. Department of Labor,
        Employment and Training Administration (USDOL/ETA), used under the{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> license. Modifications: occupation titles
        and job titles were filtered to the roles shown here and matched to them. Suggested moves and skill
        differences are computed here from O*NET related occupations, knowledge, skills and software ratings. USDOL/ETA has not approved, endorsed
        or tested these modifications. O*NET® is a trademark of USDOL/ETA.
      </p>
      <p>
        AI usage per task comes from the{" "}
        <a href="https://huggingface.co/datasets/Anthropic/EconomicIndex">Anthropic Economic Index</a> (CC BY), release
        of 26 June 2026, covering Claude.ai usage in April and May 2026. “Mostly automation” or “mostly augmentation”
        means at least 55% of classified use. Only about one in six O*NET tasks has data; the rest are “unknown”.
      </p>
      <p>
        This service uses the <a href="https://esco.ec.europa.eu/">ESCO classification</a> of the European Commission
        (v1.2.1), joined with the official <a href="https://esco.ec.europa.eu/en/use-esco/other-crosswalks">ESCO–O*NET
        crosswalk</a>. Modifications: only exact and close matches are used, and essential skills are compared between
        occupations to suggest what to build. Job titles from ESCO are added to search.
      </p>
      <h2>Your input</h2>
      <p>Searching and task matching happen in your browser. What you type is not sent anywhere or saved.</p>
      <p>Page visits are counted with Umami. What you type and which role you open are not included.</p>
      <p>
        Matching is by keywords with a short list of synonyms. On 30 made-up examples, the expected occupation was
        among the top three every time with a job title, and about two times in three without one.
      </p>
    </article>
  );
}
