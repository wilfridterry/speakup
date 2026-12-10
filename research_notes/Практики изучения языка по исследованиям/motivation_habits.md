# Motivation, habit formation, and effectiveness of mobile language-learning apps (adult self-learners)

Context: adult Russian speaker, A2–B1 English, goal = speaking, self-study via Telegram bot + mini-app (daily reminder at a chosen hour, streak counter, stats, 10 new phrases/day, AI chat practice).

Evidence-strength legend used below: **Strong** = several meta-analyses or a large preregistered/field dataset; **Moderate** = one meta-analysis with heterogeneity, or consistent experiments; **Weak** = single small study, correlational, industry-internal A/B test without methods, or a blog. **[IND]** = industry-funded or industry-authored (Duolingo).

Source note: items marked "(not re-fetched this session)" are standard, well-known citations given from the researcher's background knowledge with DOIs. Their headline numbers match the published abstracts, but the writer should spot-check them before quoting exact decimals.

---

## 1. Habit formation, implementation intentions, reminders, streaks

### Takeaway
Habits form slowly and unevenly. The median time to automaticity is about 2 months, with a range of about 3 weeks to 8+ months, and missing a single day does not derail the habit. Implementation intentions ("if/when X, then I will Y") have a medium-to-large effect (d≈0.65) and cost nothing to add. Reminders and streaks raise engagement by small but real amounts, mostly shown by industry A/B tests. Streaks without slack risk an "abstinence-violation" collapse after a break. Slack built into the goal (streak freezes, "emergency reserves") has experimental support.

### Cited Findings
- **Lally et al. (2010)** (n=96 adults choosing a daily eating/drinking/exercise behaviour in a consistent context; 12 weeks). Median time to reach 95% of the asymptote of automaticity was **66 days, range 18–254 days**. **Missing one opportunity did not materially affect** the habit-formation curve. Complex behaviours (exercise) took longer than simple ones (drinking water). — [Lally et al., Eur J Soc Psychol 40(6), doi:10.1002/ejsp.674](https://doi.org/10.1002/ejsp.674) (not re-fetched this session). Strength: Moderate (small sample, self-reported automaticity, sizeable dropout from the analysis).
- **Buyalskaya, Ho, Milkman, Li, Duckworth & Camerer (2023, PNAS)** used machine learning on >12M gym check-ins (about 30,000 gym-goers over 4 years) and >40M hand-washing events (about 3,000 hospital workers). A habit, defined as behaviour becoming predictable from context, took **months for gym attendance but weeks for hand-washing**. There is "no magic number". More habitual gym-goers were less responsive to an intervention, which is consistent with insensitivity to reward devaluation. — [PNAS / PMC10151500](https://pmc.ncbi.nlm.nih.gov/articles/PMC10151500); [Caltech summary](https://neuroscience.caltech.edu/news/no-magic-number-for-time-it-takes-to-form-habits). Strength: Strong (huge field data), but the behaviours are not language learning.
- Context stability matters. Habit theory holds that repeating a behaviour in the same context makes it automatic, and Duolingo explicitly bases its streak design on this. — [Duolingo blog: streak research](https://blog.duolingo.com/duolingo-streak-research/) [IND]; see also [Gardner, Lally & Wardle 2012, Br J Gen Pract, doi:10.3399/bjgp12X659466](https://doi.org/10.3399/bjgp12X659466) (not re-fetched).
- **Gollwitzer & Sheeran (2006) meta-analysis**: 94 independent tests, >8,000 participants. Implementation intentions improved goal attainment with **d = 0.65** (medium-to-large). Effects held for initiating action, shielding goals from distraction, and disengaging from failing routines. — [Adv Exp Soc Psychol 38:69–119, doi:10.1016/S0065-2601(06)38002-1](https://doi.org/10.1016/S0065-2601(06)38002-1) (not re-fetched). Strength: Strong for the general effect. Later work notes publication bias that likely inflates d. I found no language-app-specific trial.
- **Notifications (Duolingo, Yancey & Settles, KDD 2020)**: a "sleeping, recovering" bandit that chooses which reminder template to send gave **+0.5% total DAU and +2% new-user retention** over a strong baseline. Templates lose effect with repetition ("recovering" = novelty wears off and recovers after rest). Some templates are only eligible with a 3+ day streak. — [Yancey & Settles 2020 PDF](https://research.duolingo.com/papers/yancey.kdd20.pdf) [IND]. Strength: Moderate (rigorous A/B test, huge N, but the effect measured is engagement, not learning).
- **Streak milestone animation**: **+1.7%** in the probability that new learners are still active at day 7. **Allowing up to 2 streak freezes**: **+0.38% daily active learners**, with no reported increase in skipping lessons. Learners who reached a 7-day streak were **3.6× as likely to complete a course**. That last figure is correlational and selection-confounded. More than 6M learners hold a 7+ day streak. — [Duolingo blog: streak research](https://blog.duolingo.com/duolingo-streak-research/) [IND]. Strength: Weak–Moderate (no methods published).
- A claimed "21% churn reduction among at-risk users from Streak Freeze" circulates in a portfolio case study but **could not be traced to a primary Duolingo source**. Do not use it. — [portfolio case study](https://jiwonvyoo.github.io/portfolio/case/duolingo/duo.html).
- **Slack / "emergency reserves" (Sharif & Shu)**: a challenging goal with a few allowed skips was preferred to easy goals and to strict goals (JMR 2017). After a missed sub-goal, reserve-framed goals produced **more perceived progress, commitment and persistence**. Evidence: 1 field study (about 270 people, month-long step challenge) and 4 lab studies. The optimal reserve size is unknown, and too much slack may backfire. — [Sharif & Shu, OBHDP 2019 PDF](https://anderson-review.ucla.edu/wp-content/uploads/2021/03/Sharif-Shu_EmergencyReserveFailure_OBHDP2019.pdf); [CHIBE summary](https://chibe.upenn.edu/publications/nudging-persistence-after-failure-through-emergency-reserves/); [UCLA Anderson Review](https://anderson-review.ucla.edu/emergency-reserves/). Strength: Moderate (one lab group, no independent replication found). This is the study Duolingo cites as the rationale for Streak Freeze.
- **Harm side of streaks**: an analysis of 859 streak designs argues that streaks work by loss aversion and fear, while habit research (Lally) shows a single missed day barely matters. This is an opinion/design review, not peer-reviewed. — [Mobbin: "Streaks are about losing"](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs.md). Strength: Weak.
- Peer-reviewed consumer research (Silverman & Barasch 2023, *J Consumer Research*) reports that **breaking a streak lowers subsequent engagement** more than the lost day would predict: people "give up" after a broken streak. — [doi:10.1093/jcr/ucac029](https://doi.org/10.1093/jcr/ucac029) (not re-fetched this session; verify details). Strength: Moderate.
- Duolingo's retention lead says **retention is most fragile in the first 7 days**. — [Lenny's Newsletter: Behind the product, Duolingo streaks](https://lennysnewsletter.com/p/behind-the-product-duolingo-streaks) [IND interview]. Strength: Weak (anecdotal, from an insider).

### Inferences
- Expect about 2–3 months, not 21 days, before daily practice feels automatic. The app should frame the first 8–10 weeks as the "habit-building phase" and not treat early wobbles as failure.
- Keep the streak, but add **streak freezes or "reserve days"**, e.g. 1–2 per week, earned or automatic. Reframe a miss as "used a reserve day" rather than "streak lost". Also show a long-horizon metric that cannot be lost, such as total active days or a weekly consistency like "5/7 this week", so that one broken day does not trigger the give-up effect.
- Add an **implementation-intention step at onboarding** and in weekly reviews. Example: "After [morning coffee / commute on metro], I will open the bot and do my phrases." Tie the reminder hour to that anchor event. The reminder hour itself acts as a context cue.
- Vary reminder wording (the novelty decay result). Mention the streak in the reminder only after it exists (3+ days). Avoid guilt-tripping copy. For a single-user personal app, a simple rotation of 5–10 templates approximates the bandit benefit.
- Reminders and streaks move *engagement* by roughly 0.4–2%-scale effects in huge populations. For one person, their main value is the **context cue and visible commitment**, not a guaranteed learning gain.

### Gaps
- No RCT on streaks or streak freezes in language learning with *learning outcomes* as the dependent variable. All streak data are Duolingo-internal and engagement-only.
- No study found testing implementation intentions specifically inside language apps.
- The optimal number of freezes is unknown (Sharif raised this as an open question).

---

## 2. Gamification: engagement vs learning outcomes

### Takeaway
Across education, gamification has small-to-medium positive effects on learning (g≈0.25–0.5). Effects on motivation and behaviour are smaller and less robust in rigorous studies. Language-specific pooled estimates range from g≈0.38 to ≈0.96, but they come from smaller and weaker meta-analyses with high heterogeneity and likely novelty and publication bias.

### Cited Findings
- **Sailer & Homner (2020), Educational Psychology Review** meta-analysis: gamification effects were **cognitive g = 0.49, motivational g = 0.36, behavioural g = 0.25**. Only the cognitive effect remained stable when the analysis was limited to high-rigor studies. Moderators included combining game fiction with social interaction (competition plus collaboration). — [doi:10.1007/s10648-019-09498-w](https://link.springer.com/article/10.1007/s10648-019-09498-w) (figures from background knowledge, matching the abstract). Strength: Moderate–Strong.
- **Bai, Hew & Huang (2020)**: gamification on academic achievement **g = 0.504** overall and **g = 0.377 for language-related disciplines**. — cited via [encyclopedia.pub entry](https://encyclopedia.pub/entry/history/show/107433). Strength: Moderate.
- Other general meta-analyses give a correlation of **r = .31 [.11, .47]** with learning outcomes, and an overall **g = 0.257** for gamified vs non-gamified learning. The wide spread signals heterogeneity. — [Frontiers in Psychology 2023](https://www.frontiersin.org/articles/10.3389/fpsyg.2023.1253549/full); [ETR&D 2023](https://link.springer.com/article/10.1007/s11423-023-10337-7). Strength: Moderate.
- **EFL-specific meta-analysis: g = 0.517** (k = 11, N = 610). The same source says no prior meta-analysis focused solely on foreign-language gamification. — [encyclopedia.pub](https://encyclopedia.pub/entry/history/show/107433). Strength: Weak–Moderate (small k).
- A foreign-language gamification **thesis** (41 studies, 45 effect sizes, N = 2,689) reports **ES = 0.957** for achievement. It is not peer-reviewed and probably inflated. — [Marmara University repository](https://openaccess.marmara.edu.tr/entities/publication/78e3776d-7138-4858-a243-5e17e31be12b). Strength: Weak.
- In the Duolingo case study (Loewen et al. 2019), learners liked the gamification and flexibility but reported **inconsistent motivation**. — [ReCALL abstract](https://www.cambridge.org/core/journals/recall/article/abs/mobileassisted-language-learning-a-duolingo-case-study/A4D7C8F71782A37D258C19F357DDBCBE). Strength: Weak (n=9).

### Inferences
- Gamification (streak, stats, milestones) is worth keeping as a **thin layer**. Its learning value comes from making the learner do more retrieval practice, not from points per se. Prioritise elements that carry *information* about competence (accuracy, phrases mastered, can-do progress) over pure points or badges.
- With a single user there is no social comparison or competition. Some of the moderator benefit (social interaction) is therefore unavailable, unless an accountability partner or sharing is added.

### Gaps
- No high-quality meta-analysis of gamification specifically for adult self-study language apps. The language-specific estimates rely on small k, mostly classroom samples, and short durations, where novelty effects are likely.

---

## 3. MALL meta-analyses, Duolingo efficacy, and limits for speaking

### Takeaway
Mobile-assisted language learning beats comparison conditions with a medium effect (d≈0.5). Most studies are short, vocabulary-focused and classroom-embedded. Duolingo's efficacy studies show gains in reading and listening, but speaking gains are modest, mostly reaching Novice-Mid to A2 after a beginner course. Most of these studies are Duolingo-funded or Duolingo-authored. Apps alone are a weak route to speaking proficiency.

### Cited Findings
- **Sung, Chang & Yang (2015)**: MALL meta-analysis of 44 peer-reviewed articles and dissertations (1993–2013), N = 9,154. **Overall mean ES = 0.55**, with some sources citing 0.54. — [NTNU repository record](https://scholar.lib.ntnu.edu.tw/en/publications/how-effective-are-mobile-devices-for-language-learning-a-meta-ana-2/). Strength: Moderate (older studies, many short interventions).
- **Cho et al. (2018)**: 20 studies, 22 effect sizes, **mean ≈ 0.51**. A later comprehensive MALL meta-analysis (1994–2019) gives **0.72 for between-group** and **1.16 for within-group** designs. Within-group pre/post effects are inflated. — [MDPI Education Sciences 2018](https://www.mdpi.com/2227-7102/8/3/105); [PMC9479751 MALL apps meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC9479751/). Strength: Moderate.
- **Vesselinov & Grego (2012)**: **about 34 hours of Duolingo ≈ one first college semester** of Spanish. The study was **commissioned by Duolingo**, used no control group, and showed high attrition. — referenced in [Loewen et al. 2019 / ReCALL](https://cambridge.org/core/services/aop-cambridge-core/content/view/A4D7C8F71782A37D258C19F357DDBCBE/S0958344019000065a.pdf/mobileassisted_language_learning_a_duolingo_case_study.pdf) [IND]. Strength: Weak.
- **Loewen et al. (2019), ReCALL 31(3)**: 9 university participants learning Turkish on Duolingo for a semester. They improved on L2 measures, and **time on app correlated moderately with gains**. Motivation was inconsistent and learners were frustrated with the materials. — [Cambridge abstract](https://www.cambridge.org/core/journals/recall/article/abs/mobileassisted-language-learning-a-duolingo-case-study/A4D7C8F71782A37D258C19F357DDBCBE). Strength: Weak (n=9, independent).
- **Jiang et al. (2021), Foreign Language Annals**: learners who finished beginner Duolingo courses reached **ACTFL Intermediate Mid/High in reading and Intermediate Low in listening**. — [NAU experts record](https://experts.nau.edu/en/publications/evaluating-the-reading-and-listening-outcomes-of-beginning-level-/); [Duolingo whitepaper](https://duolingo-papers.s3.amazonaws.com/reports/Duolingo_whitepaper_language_read_listen_2021.pdf) [IND]. Strength: Weak–Moderate (no control group, completers only, so survivorship bias).
- **Duolingo speaking report (Jiang et al., DRR-21-02)**: after beginner Spanish/French courses, the **posttest speaking mean was 2.52 ≈ ACTFL Novice Mid**. The authors call the speaking gains **"modest"**, though they also say most participants reached A2 or above. — [Duolingo speaking whitepaper (Scribd copy)](https://www.scribd.com/document/629439838/Duolingo-Speaking-Whitepaper); [Duolingo blog](https://blog.duolingo.com/how-well-does-duolingo-teach-speaking-skills) [IND]. Strength: Weak. The internal tension (Novice Mid vs "A2+") should be noted.
- **Smith, Jiang & Peters (2024), LLT 28(1)**: 48 independent learners of Spanish over 3 months, **about 27 hours**. They "significantly improved in all receptive and productive ability measures", including speaking, writing and pronunciation. **Session completion, accuracy rate and positive user experience** were associated with growth. Two of the three authors are Duolingo employees. Effect sizes were not visible in the accessible abstract. — [LLT item page](https://www.lltjournal.org/item-detail/1152/) [IND]. Strength: Weak–Moderate (peer-reviewed, but no control group and industry co-authors).

### Inferences
- Apps reliably build **receptive knowledge and vocabulary**. Speaking needs **pushed output and interaction**: producing language under time pressure, getting feedback, and negotiating meaning. The existing **AI chat practice** is the component most aligned with the user's speaking goal and should be central, not an extra.
- Suggested shifts:
  - Make AI chat use the day's phrases, so recall happens in production.
  - Add voice input (speech) rather than only typed chat.
  - Add short timed "say it" drills.
  - Track a speaking-specific metric (minutes of speaking, number of phrases produced in chat, self-rated can-do statements).
- Expect app-only results at about 30 hours to look like "basic receptive gains, modest speaking". At A2–B1, the user should plan supplementary real conversation (tutor or exchange) to convert knowledge into fluency.

### Gaps
- Burston's MALL reviews (ReCALL, 2015 onward) find few MALL studies with rigorous outcome measures. Exact figures were not retrieved this session.
- No independent RCT of Duolingo or a similar app with a control group and speaking outcomes was found.
- No evidence found specifically on LLM/AI chat practice effects on speaking for adults. This is a newer literature, not covered here.

---

## 4. L2 motivation: ideal L2 self, SDT, goals, progress, flow, anxiety

### Takeaway
A vivid "ideal L2 self" correlates strongly with *intended effort* (r≈.61) but only weakly with *actual achievement* (r≈.20). Motivation talk is therefore cheap, and behaviour systems matter more. Language anxiety has a moderate negative relationship with achievement (r≈−.36), which is directly relevant to speaking practice. Self-determination theory and goal-setting theory support autonomy, competence feedback and specific proximal goals.

### Cited Findings
- **Al-Hoorie (2018) meta-analysis of the L2 Motivational Self System**: 39 samples, N = 32,078.
  - With intended effort: **ideal L2 self r = .61, ought-to L2 self r = .38, L2 learning experience r = .41**.
  - With objective achievement: **r = .20, −.05, .17** respectively.
  - Heterogeneity was substantial. Item-wording overlap inflates the effort correlations.
  — [SSLLT 8(4):721–754](https://pressto.amu.edu.pl/index.php/ssllt/article/view/12295). Strength: Moderate–Strong.
- Al-Hoorie, Hiver & In'nami (2023) report **severe discriminant-validity problems** in the L2MSS scales. — [SSLA "Validation crisis"](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/validation-crisis-in-the-l2-motivational-self-system-tradition/B3C44AE6CCAB93C1C68605A5BFBBF34C). Strength: Moderate (methodological critique).
- **Teimouri, Goetze & Plonsky (2019), SSLA 41(2)**: 97 reports, 105 samples, N = 19,933, 23 countries, 216 effect sizes. **L2 anxiety–achievement r = −.36** (about 13% of variance, moderate). Effects varied by achievement measure, educational level, target language and anxiety type. — [NAU experts record](https://experts.nau.edu/en/publications/second-language-anxiety-and-achievement/); [Cambridge](https://www.cambridge.org/core/product/CACD4B38845D14620C6C46F741578042). Strength: Strong (correlational, so causal direction is unclear).
- A companion meta-analysis covers foreign language classroom anxiety (Botes, Dewaele & Greiff 2020). — [PDF](https://orbilu.uni.lu/bitstream/10993/64129/1/FLCA_Meta_Analysis_Botes_Dewaele_Greiff_2020.pdf) (numbers not extracted this session).
- **Self-determination theory**: autonomy, competence and relatedness support intrinsic motivation and well-internalised extrinsic motivation. — [Ryan & Deci 2000, Am Psychol 55(1), doi:10.1037/0003-066X.55.1.68](https://doi.org/10.1037/0003-066X.55.1.68) (not re-fetched). Strength: Strong as a general theory, but no L2-app-specific effect size was retrieved.
- **Goal-setting theory**: specific, challenging goals with feedback outperform "do your best" goals. — [Locke & Latham 2002, Am Psychol 57(9), doi:10.1037/0003-066X.57.9.705](https://doi.org/10.1037/0003-066X.57.9.705) (not re-fetched). Strength: Strong (general).
- In the Duolingo 2024 study, **accuracy rate and session completion** (competence signals) were associated with growth. — [LLT](https://www.lltjournal.org/item-detail/1152/) [IND].

### Inferences
- Do not rely on inspiration. Ideal-self visualisation raises *intentions*, not outcomes. Pair a short "future English-speaking me" vision with implementation intentions and daily behaviour tracking (see section 1).
- **Anxiety is the speaking bottleneck.** AI chat is a low-stakes rehearsal space, a plus. Keep correction gentle and optional: correct after the turn, not mid-sentence. Let the user choose topics (autonomy) and gradually raise difficulty.
- Express visible progress in **speaking can-do terms**. Examples: "you can now order food, describe your job, talk about weekend plans", mapped to CEFR A2→B1 descriptors. This works better than raw counts and serves competence needs plus specific goals.
- The current "10 new phrases/day" is a good specific goal. Let the user adjust it (autonomy), and auto-suggest lowering it when reviews pile up, to protect accuracy and competence.

### Gaps
- No meta-analytic effect size retrieved for SDT constructs in L2 learning, or for flow in language apps.
- No study found on "visible progress" displays specifically in language apps.

---

## 5. Dosage, session length, dropout and persistence

### Takeaway
There is no solid evidence for an optimal daily minutes figure. The best-documented app gains come at about 27–34 hours over about 3 months, roughly 15–25 min/day. Dropout from self-study apps is high. Persistent learners show longer active stretches and shorter breaks, and grit (perseverance) and age predict staying.

### Cited Findings
- **Smith, Jiang & Peters 2024**: significant gains after **about 27 hours over 3 months** (about 18 min/day if daily). — [LLT](https://www.lltjournal.org/item-detail/1152/) [IND].
- **Vesselinov & Grego 2012**: about 34 hours ≈ one college semester (commissioned, weak). — via [Loewen et al. 2019 PDF](https://cambridge.org/core/services/aop-cambridge-core/content/view/A4D7C8F71782A37D258C19F357DDBCBE/S0958344019000065a.pdf/mobileassisted_language_learning_a_duolingo_case_study.pdf) [IND].
- **Loewen et al. 2019**: there was a moderate positive correlation between time on Duolingo and gains, meaning that dose matters. — [ReCALL](https://www.cambridge.org/core/journals/recall/article/abs/mobileassisted-language-learning-a-duolingo-case-study/A4D7C8F71782A37D258C19F357DDBCBE).
- **Hwang et al. (2024, SSLA)** combined a survey of 3,670 adult MALL users (Mango Languages, UTAUT) with usage logs. **Persistent learners had longer stretches of active use, shorter breaks before returning, and fewer dropouts, even when they paused more often.** — [Cambridge PDF](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/C1186B329F808A11DDF2C748E77FD1EE/S0272263124000354a.pdf/div-class-title-acceptance-and-engagement-patterns-of-mobile-assisted-language-learning-among-non-conventional-adult-l2-learners-a-survival-analysis-div.pdf). Strength: Moderate.
- In a longitudinal Duolingo study, **L2 grit (perseverance of effort) and age** were the meaningful predictors of attrition. Sample size was not verified. — [NAU experts record](https://experts.nau.edu/en/publications/l2-grit-and-age-as-predictors-of-attrition-in-mobile-assisted-lan/). Strength: Weak–Moderate.
- The term "app attrition" has been proposed in a McGill thesis, citing reduced motivation and social isolation. — [McGill eScholarship](https://escholarship.mcgill.ca/downloads/k643b581s). Strength: Weak.
- **Spacing effect** (Cepeda et al. 2006 meta-analysis): distributed practice beats massed practice for retention. The optimal gap grows with the desired retention interval. — [Psychol Bull 132(3), doi:10.1037/0033-2909.132.3.354](https://doi.org/10.1037/0033-2909.132.3.354) (not re-fetched). Strength: Strong. This supports short daily sessions with SRS over weekend cramming.
- Retention is most fragile in the first 7 days (Duolingo insider). — [Lenny's Newsletter](https://lennysnewsletter.com/p/behind-the-product-duolingo-streaks) [IND].

### Inferences
- **A realistic target is 15–25 min/day**, split roughly as: about 5–10 min SRS review, about 5 min new phrases, and 5–10 min AI speaking. Have a **"minimum viable day" of about 2–5 min** (reviews only) that still counts for the streak, which protects the habit on bad days.
- Watch the review load. Ten new phrases a day produces a growing review queue (roughly 10 × average reviews per item). If daily time exceeds about 25–30 min, throttle new items automatically. Overload is a plausible dropout trigger (inference, not directly tested).
- Because "shorter breaks before returning" predicts persistence, design a **re-entry flow**. After a lapse, show a light catch-up rather than a mountain of overdue cards: cap overdue reviews per day, with no guilt messaging.

### Gaps
- No experimental study comparing daily session lengths (e.g., 5 vs 15 vs 30 min) in language apps.
- No reliable public figures found for app-wide dropout rates (e.g., % active at day 30). Duolingo does not publish these with methods.

---

## 6. Sleep and vocabulary consolidation

### Takeaway
Sleep after learning helps adults retain and integrate new words (meta-analytic g≈0.50). This is a cheap, evidence-backed reason to place some study in the evening and review the next morning.

### Cited Findings
- **Schimke, Copland, Angwin & Cheng (2021), Psychonomic Bulletin & Review**: systematic review and meta-analysis of 25 studies and 42 outcome measures. **Sleep beat wakefulness for novel word learning, g = 0.50**, across recall, recognition and lexical integration. — [record](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi...........140bdfc190e39aac938a1b5cf1e00f6b); [OUCI](https://ouci.dntb.gov.ua/works/4KyKYZp9). Strength: Moderate–Strong (lab paradigms with artificial words).
- For words learned **from sentence context**, a later study found **no sleep benefit** over wake. — [PMC10275344](https://pmc.ncbi.nlm.nih.gov/articles/PMC10275344). Strength: Weak (single study), but it bounds the generality of the effect.
- Novel words learned from stories became integrated with existing lexical knowledge only after offline consolidation. — [UCL Discovery PDF](https://discovery.ucl.ac.uk/id/eprint/10172182/1/The%20Role%20of%20Sleep%20in%20Learning%20New%20Meanings%20for%20Familiar%20Words%20through%20Stories.pdf). Strength: Weak–Moderate.
- Richer existing vocabulary may support consolidation (James et al. 2017 review). — [White Rose eprint](https://eprints.whiterose.ac.uk/113350/1/NBB_review_paper.pdf). Strength: Moderate (mostly child data).

### Inferences
- Offer an optional **evening "new phrases" slot** with a **morning review** of the same phrases. This also fits a two-anchor habit design (morning review + evening learn). Do not push late-night sessions that cut into sleep.
- The effect is shown for discrete word-form and meaning learning. It is plausible but not proven for multi-word phrases and speaking fluency.

### Gaps
- No studies retrieved on sleep and consolidation of multi-word phrases or chunks, or of speaking fluency, in L2 adults.

---

## Summary of concrete app implications (for the report writer)

| Feature | Verdict | Evidence basis |
|---|---|---|
| Daily reminder at chosen hour | **Keep**, and tie it to an anchor event through an implementation intention; rotate wording | Gollwitzer & Sheeran d=.65; Yancey & Settles +0.5% DAU [IND] |
| Streak counter | **Keep, but add 1–2 freezes/reserve days per week**; plus an unlosable "total days" / weekly consistency metric; no guilt copy | Lally (one miss doesn't matter); Sharif & Shu; Duolingo +0.38% DAU [IND]; broken-streak give-up effect |
| Stats (reviewed, accuracy, learned) | **Keep**, and add speaking can-do progress (CEFR A2→B1) and speaking minutes | Sailer & Homner (informational feedback); goal-setting; accuracy predicted gains (Smith et al. 2024) [IND] |
| 10 new phrases/day | **Keep as default**; make it user-adjustable and auto-throttle when the review load is high; add a "minimum day" mode | Spacing effect; persistence and overload (inference) |
| AI chat practice | **Make central for the speaking goal**: use today's phrases, add voice, use gentle delayed correction, let the user pick topics | Apps alone give modest speaking gains (Duolingo speaking report); anxiety r=−.36 |
| Timing | Offer evening learning plus morning review | Sleep meta-analysis g=.50 |
| Onboarding | Ask "when/where will you practise?" (implementation intention) and set expectations: about 2 months to automaticity | Lally median 66 days; Buyalskaya 2023 |
