# Memory-based vocabulary and phrase learning for adult L2 learners: evidence and implications for the flashcard app

App context (for reference): Telegram mini-app. Each phrase (chunk) has two FSRS cards: recognition EN→RU and production RU→EN, answered aloud and checked by Whisper. TTS audio. AI-generated decks of about 30 phrases with example sentences. 10 new phrases/day. The production card unlocks the day after the first recognition review. The learner is an adult Russian speaker at A2–B1 whose goal is speaking.

Evidence-strength legend used below: **STRONG** = several meta-analyses or many replications; **MODERATE** = a meta-analysis with heterogeneity, or consistent primary L2 studies; **WEAK/CONTESTED** = few studies, mixed results, or lab-only/non-L2 evidence.

## 1. Spaced repetition / distributed practice (spacing, lags, expanding vs equal intervals, SM-2 vs FSRS, desired retention)

### Takeaway
Spacing is one of the best-supported practices for L2 vocabulary (**STRONG**). The L2-specific meta-analysis by Kim & Webb (2022) reports a medium-to-large effect, and longer spacing beats shorter spacing on delayed tests. Expanding and equal schedules are statistically equivalent (Kim & Webb 2022; Nakata's own critical review). So what matters is *that* items are spaced and that lags grow with the desired retention interval, not a particular expanding formula. On the algorithm side, the open FSRS benchmark (about 350M reviews from about 10k users) shows FSRS-6 predicting recall better than older models such as HLR and Ebisu. That is evidence about *prediction accuracy*, not a controlled learning-outcome trial.

### Cited Findings
- Kim & Webb (2022), *Language Learning* 72(1), 269–319: 98 effect sizes from 48 experiments (N = 3,411). Spacing had a "medium-to-large effect" on L2 learning. Shorter spacing matched longer spacing on immediate posttests but was worse on delayed posttests. Equal and expanding spacing were statistically equivalent. Heterogeneity was moderated by learning target, number of sessions, and retention interval. A later paper notes the benefit was more robust for vocabulary than for grammar. — [Kim & Webb 2022 record (BL)](https://eld.bl.uk/catalog/100152978253_0x000001); [SSLLT paper citing it](https://pressto.amu.edu.pl/index.php/ssllt/article/view/35602)
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008), *Psychological Science*: more than 1,350 participants, gaps up to 3.5 months, tests up to 1 year. The optimal gap *increased* in absolute terms with test delay, but as a *ratio* it declined from about 20–40% of a 1-week delay to about 5–10% of a 1-year delay (the in-press version states about 20% at one year; the published abstract is the safer citation). — [PubMed 19076480](https://pubmed.ncbi.nlm.nih.gov/19076480/)
- Nakata (2015), SSLA: 128 Japanese university students, 20 English–Japanese pairs. Expanding spacing showed a limited but significant advantage over equal spacing. The *amount* of spacing (massed / short / medium / long) had a significant main effect with large effect sizes, so introducing spacing matters more than its shape. — [Cambridge SSLA](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/effects-of-expanding-and-equal-spacing-on-second-language-vocabulary-learning/D1D796306985C52F9BE7A1200AC50DB9); [summary in SSLLT](https://pressto.amu.edu.pl/index.php/ssllt/article/download/49487/43675/136838)
- Mixed evidence on expanding schedules: Schuetze (2015) found expanding better short-term but equal better long-term. Kang et al. (2014) found no delayed-test difference. Nakata's 2018 critical review concluded that the pedagogical value of expanding spacing "may be limited". — [Kansai University review PDF](https://kansai-u.repo.nii.ac.jp/record/10256/files/KU-1100-20181000-02.pdf); [SSLLT summary](https://pressto.amu.edu.pl/index.php/ssllt/article/download/49487/43675/136838)
- FSRS benchmark (open-spaced-repetition/srs-benchmark), 9,999 collections and 349,923,850 evaluation reviews (excluding same-day reviews). Log loss / RMSE(bins) / AUC:
  - FSRS-6: 0.3460 / 0.0653 / 0.7034
  - FSRS-5: 0.3561 / 0.0742 / 0.7010
  - FSRS-4.5: 0.3625 / 0.0764 / 0.6891
  - HLR (Duolingo's half-life regression): 0.4694 / 0.1275 / 0.6369
  - Ebisu v2: 0.4989 / 0.1627 / 0.6051
  - LSTM: 0.3332 / 0.0538 / 0.7329
  - RWKV-Instant: 0.2773 / 0.0250 / 0.8329

  With same-day reviews included, FSRS-6 is 0.3842 / 0.0985 / 0.6830. Neural sequence models (LSTM, GRU, RWKV) beat FSRS on prediction but are heavier. — [srs-benchmark README](https://github.com/open-spaced-repetition/srs-benchmark)
- The benchmark README text gives no SM-2 / Anki-default numbers (they appear only in images). A forum post claims FSRS-5 beats SM-2-trainable for 97.4% of users, and a blog lists log loss of 0.397 (Leitner), 0.354 (SM-2) and 0.327 (FSRS v4). Both are **unverified secondary claims**. — [Anki forum](https://forums.ankiweb.net/t/fsrs-vs-sm2-in-2-seperate-profiles/52171); [DEV article](https://dev.to/palachdigital_20fd679f5fe/why-fsrs-is-better-than-sm-2-2m17); [Expertium benchmark explainer](https://expertium.github.io/Benchmark.html)
- Desired retention: workload vs retention is U-shaped, and the FSRS optimizer picks the value minimizing the workload-to-knowledge ratio. 0.90 is the documented "good starting point", not a universal optimum. Users report optimizer-suggested values around 0.82 or lower, and there is an open discussion that simulations are biased toward low retention. Interval scales roughly by ln(R)/ln(0.9). — [FSRS wiki: The optimal retention](https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-optimal-retention); [Anki forum: low optimal retention bias](https://forums.ankiweb.net/t/fixing-low-optimal-retention-bias/68506.md); [RemNote calculator](https://www.remnote.com/fsrs-retention-calculator)

### Inferences
- FSRS is a defensible choice. Its advantage is better recall *prediction*, and therefore fewer wasted reviews at a target retention. It is not proof of better learning outcomes, because no RCT compares learning gains under FSRS vs SM-2. **Evidence strength for "FSRS > SM-2 in prediction": MODERATE-STRONG (large open dataset, but run by the FSRS developers). For "FSRS > SM-2 in learning": WEAK (no controlled trials found).**
- Do not hand-craft expanding steps. Let FSRS set intervals, which matches the Kim & Webb equivalence finding.
- For a speaking goal with limited daily time, desired retention around 0.85–0.90 is reasonable. Production cards are harder and more valuable for speaking, so a slightly higher target for them (e.g., 0.90) and a lower one for recognition (e.g., 0.85) is a defensible design choice. This is inference; FSRS supports per-preset retention.
- FSRS default parameters come from mostly non-speech, typed or self-graded reviews. Once enough of this app's own logs exist (FSRS guidance is typically on the order of hundreds to 1,000+ reviews), fit parameters per user, or at least per card type (recognition vs spoken production).

### Gaps
- I could not retrieve Kim & Webb's exact pooled g values or the moderator numbers. My recollection is an overall effect around d ≈ 0.7+ (spaced > massed), but it is **not verified**; check the full text (DOI 10.1111/lang.12479).
- I did not re-verify Cepeda et al. (2006, *Psychological Bulletin*) numbers in this session. Recollection: 317 experiments in 184 articles, with spacing benefits robust. Check before quoting.
- No controlled study found comparing learning outcomes under FSRS vs SM-2 vs Leitner for L2 vocabulary.
- No benchmark split for language vocabulary vs other content, or for spoken-production cards.

## 2. Retrieval practice / testing effect; recall vs recognition; receptive (L2→L1) vs productive (L1→L2) retrieval

### Takeaway
The testing effect is **STRONG**. Rowland (2014) reports g = 0.50 vs restudy, larger at retention intervals over 1 day (g ≈ 0.69). Adesope et al. (2017) report a similar or larger effect. In L2 vocabulary, direction matters: learning transfers best to the format that was practised (**MODERATE**). Productive retrieval (L1→L2) builds the productive knowledge needed for speaking, while receptive retrieval is more time-efficient for receptive knowledge. Multiple successful retrievals per word help, but returns diminish per unit of time (Nakata 2017).

### Cited Findings
- Rowland (2014), *Psychological Bulletin* meta-analysis: testing vs restudy g = 0.50. Larger when the retention interval exceeds 1 day (g = 0.69). — [PubMed 25150680](https://pubmed.ncbi.nlm.nih.gov/25150680/); [Rowland PDF](https://courseware.epfl.ch/assets/courseware/v1/fdde2f0aa590bf3b1324077a6bf1540c/asset-v1%3AEPFL%2BDEMO%2B2020%2Btype%40asset%2Bblock/Rowland2014-meta-analysis.pdf)
- Adesope, Trevisan & Sundararajan (2017), *Review of Educational Research* 87(3), 659–701: practice tests beat restudy. A secondary source reports g = 0.70 for one comparison. The commonly cited overall figure of g = 0.61 was **not confirmed** in this session. — [Sage summary](https://journals.sagepub.com/doi/10.1177/1475725717695149)
- Nakata (2017), SSLA 39(4): 98 Japanese learners, 16 word pairs, 1/3/5/7 within-session retrievals. Five and seven retrievals gave significantly higher scores than one and three at all posttest delays. But per unit of time, a single retrieval was most efficient. — [Cambridge SSLA](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/does-repeated-practice-make-perfect-the-effects-of-withinsession-repeated-retrieval-on-second-language-vocabulary-learning/F14BA8A576CD2563D14CEA46E35D842E)
- Direction of retrieval: Nakata (2016) reports that receptive recall is better in words learned per minute, but productive recall gives the largest overall gains, especially on productive tests. A small Japanese study (N = 18) found productive retrieval significantly better on a productive test. — [IRAL / De Gruyter (Nakata)](https://www.degruyterbrill.com/document/doi/10.1515/iral-2015-0022/html?lang=en); [KATE Journal 2016](https://www.jstage.jst.go.jp/article/katejournal/30/0/30_11/_article)
- Webb (2009), *RELC Journal* 40(3), on receptive vs productive learning of word pairs. The abstract was not retrieved. Webb (2005, SSLA) found writing (productive) tasks more effective when time was set by task completion. A related study found that combined receptive + productive practice gave more retention than receptive-only. — [Webb 2005 SSLA](https://www.cambridge.org/core/product/DDF362AE7B13D1949B1CD591DA2F3414); [Ma Qing PDF](https://digibug.ugr.es/bitstream/10481/53762/1/8%20%20MA%20Qing.pdf)
- Word-card synthesis (Lei & Reynolds 2022, 32 studies): 72% of studies measured only receptive meaning, and only about 28% measured productive form. The literature therefore under-tests exactly what speakers need. — [Frontiers in Psychology 2022](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2022.984211/full)
- Webb, Yanagisawa & Uchihara (2020), *Modern Language Journal* 104(4): meta-analysis of 22 studies and 100 effect sizes on flashcards, word lists, writing and fill-in-the-blanks, analysed separately for meaning recall and form recall. Flashcards gave relatively large gains. Exact g values were not retrieved. — [Cambridge record](https://www.cambridge.org/core/product/E38E3468FD2090B1FA3051051DE8E70C)

### Inferences
- Having both directions is well supported. The RU→EN spoken production card is the most important card for a speaking goal (transfer-appropriate processing). Saying it aloud (vs typing or self-grading silently) is closer to real speech.
- Recall (free production) is preferable to recognition (multiple choice) for durable, usable knowledge. The production card uses recall, which is good. The EN→RU card is also recall-of-meaning (not multiple choice), which is better than a recognition-only format.
- The "production unlocks the next day" rule is defensible but not required by evidence. Productive retrieval on day 1 right after initial exposure is effortful and may fail often. A same-day short-lag attempt (with the answer shown) is consistent with the Nakata 2017 finding that multiple early retrievals help. See section 6.

### Gaps
- I could not retrieve Webb 2009's numeric results, so the claim that productive learning yields both receptive and productive gains relies on secondary descriptions.
- No meta-analytic effect size found specifically for L1→L2 vs L2→L1 direction.
- No study found on spoken (vs typed) productive retrieval with ASR checking for vocabulary.

## 3. Formulaic language / lexical chunks / collocations vs isolated words; effect on fluency

### Takeaway
Explicit instruction in collocations and multiword items works for *learning those items* (**STRONG for knowledge gains**). An IRAL meta-analysis reports d = 1.415 for collocation instruction. Evidence that learning chunks *causes* greater speaking fluency is **MODERATE-to-WEAK**: it is mostly correlational and from small intervention studies. It suggests gains in pausing and length of fluent runs more than in raw speech rate.

### Cited Findings
- Meta-analysis on collocation instruction (IRAL, doi 10.1515/iral-2021-0218): 17 primary studies, 64 research projects, N = 3,859. Overall effect d = 1.415 (95% CI 1.189–1.641). Outcome format (constrained/selected vs free-constructed) did not yield larger effects. — [De Gruyter IRAL](https://www.degruyterbrill.com/document/doi/10.1515/iral-2021-0218/html)
- Boers & Webb (2018), *Language Teaching* 51(1): research timeline on teaching and learning collocation in adult L2 learning. A review, not a meta-analysis. — [Cambridge PDF](https://www.cambridge.org/core/services/aop-cambridge-core/content/view/A950F8F80BDD64E02D3F6052BA705478/S0261444817000301a.pdf/teaching-and-learning-collocation-in-adult-second-and-foreign-language-learning.pdf)
- Interim meta-analysis of deliberate learning of multiword expressions (8 studies, 406 learners): objective corpus frequency had a weak, possibly negative effect on learning the forms. Frequency alone doesn't make chunks easy to memorize. — [Benjamins ITL](https://benjamins.com/catalog/itl.18005.lin)
- Wood's line of work: formulaic sequences are hypothesised as key to spontaneous fluency. In a six-month observation of Japanese learners, mean length of run rose from 3.3 to 4.1 syllables (observational). Explicit-instruction intervention studies remain "very scarce" (McGuire & Larson-Hall). — [Ottawa thesis (Wood)](https://ruor.uottawa.ca/items/0d8a9524-244f-4ed1-b134-402a429bac54/full); [Hawaii ScholarSpace](https://scholarspace.manoa.hawaii.edu/server/api/core/bitstreams/4cfac547-6780-4c56-bdaa-7776823c329b/content)
- Elicited imitation study (N = 269 L1 and L2 speakers): formulaic sequences significantly reduced pauses but did not affect speech rate. — [Illinois Experts](https://experts.illinois.edu/en/publications/unpacking-the-relationship-between-formulaic-sequences-and-speech/)
- Chinese EFL learners (2022): frequency of formulaic sequences in spoken narratives correlated with speed fluency (r = 0.563) and breakdown fluency (r = 0.360). Correlational only. — [PMC9501997](https://pmc.ncbi.nlm.nih.gov/articles/PMC9501997)
- Fluency effects in standardized speaking tests (Hawaii thesis): formulaic sequences linked to fluency measures. — [Hawaii ScholarSpace](https://scholarspace.manoa.hawaii.edu/items/e8efd200-3c68-4670-9437-cc592d197e20)

### Inferences
- Choosing phrases/chunks rather than isolated words as the card unit is well aligned with a speaking goal. Chunks are retrieved as wholes, which plausibly reduces pausing. The AI deck generator should favour high-utility spoken chunks (e.g., "I'm not sure that…", "it depends on", "to make a decision") over rare idioms. Frequency/utility should drive *selection*, even though frequency doesn't make memorizing easier.
- Production cards for chunks should accept minor variation (articles, contractions) in Whisper checking. Otherwise learners are punished for acceptable variants. This is an inference about design, not a research finding.
- Russian L1 risk: collocation errors from L1 transfer (e.g., "make a photo" vs "take a photo") are a classic issue. Highlighting L1–L2 mismatches in card notes is consistent with Boers-style awareness-raising, though I did not find an effect size specifically for this.

### Gaps
- Specific Boers & Lindstromberg mnemonic-technique effect sizes (alliteration, etymological elaboration), Pellicer-Sánchez reading-exposure studies, Siyanova-Chanturia processing-advantage studies and Wray's theory were not retrieved in this session.
- No RCT found showing that flashcard learning of chunks transfers to spontaneous speaking fluency.

## 4. Desirable difficulties, interleaving, generation, feedback timing; semantic clustering caveat

### Takeaway
The semantic-clustering caveat is the most L2-specific finding here: learning semantically related words together (e.g., all fruit, all body parts) increases *interference errors* (Nakata & Suzuki 2019), even when overall scores are not significantly different. Desirable difficulties such as retrieval and spacing are strongly supported. Interleaving and feedback-timing evidence specific to L2 vocabulary is thinner (**MODERATE/WEAK**). Always giving the correct answer after a retrieval attempt is the safe default.

### Cited Findings
- Nakata & Suzuki (2019), SSLA 41(2), 287–311: no significant posttest-score difference between semantically related and unrelated sets, but related items produced more interference errors. Spacing was examined as a way to reduce interference. Earlier studies (Tinkham and others) argued that semantic clustering inhibits learning, but recent results are inconsistent. — [Cambridge SSLA](https://www.cambridge.org/core/product/F58BA8D70385603B9C42E408BFCB8A10); [ERIC EJ1221509](https://eric.ed.gov/?id=EJ1221509)
- Production during early learning: a 2024 JEP:LMC paper found that production *helped* early (after short training) but became *detrimental* after additional training. The authors are not confirmed by the search; I did not retrieve Barcroft's work on forced output during initial exposure. — [ADDI EHU record](https://addi.ehu.eus/handle/10810/56405)
- Carpenter & Olson (2012) is relevant to metacognition, a desirable-difficulty concern: learners were overconfident with picture cues. Retrieval practice removed this overconfidence. — [Princeton record](https://collaborate.princeton.edu/en/publications/is-a-picture-really-worth-a-thousand-words-evaluating-contributio/)

### Inferences
- AI deck generation of thematic decks of about 30 phrases (e.g., "at the restaurant") risks semantic clustering. This matters most for near-synonyms and same-category items ("borrow/lend", "say/tell/speak/talk", "make/do"). Mitigations: (a) avoid putting near-synonyms or minimal-contrast pairs into the same day's new batch; (b) mix new items from different decks; (c) themes built on *situations* (loosely related, thematic clustering) are less risky than *semantic categories*. That last point is a commonly cited distinction in the literature (e.g., Tinkham 1997), but its effect size was not retrieved here.
- Feedback: after a spoken attempt, always show and play the correct answer, even when the attempt was correct. Immediate vs delayed feedback timing has not been shown to be critical in vocabulary flashcards (gap).
- Interleaving new and review cards (as FSRS queues naturally do) is reasonable. Don't build "blocked" sessions of one theme only.

### Gaps
- No L2-vocabulary meta-analysis found for interleaving, generation effect, or feedback timing. General cognitive-psychology meta-analyses exist (e.g., interleaving, Brunmair & Richter 2019) but were not retrieved in this session.
- Tinkham (1993/1997) and Erten & Tekin (2008) numbers were not retrieved.

## 5. Dual coding: images, audio/TTS, pronunciation, saying aloud (production effect)

### Takeaway
Saying items aloud has a reliable memory benefit in lab studies (production effect), and some evidence suggests it is *larger in L2* (**MODERATE**). Pictures help only when learners don't become overconfident; retrieval practice removes that overconfidence (**MODERATE**, mostly lab studies with single words). For abstract phrases and chunks, images are often impossible or misleading, so audio is the more useful second channel.

### Cited Findings
- In bilingual speakers, a pronounced production effect (better recognition of words read aloud vs silently) was found in both L1 and L2, and it was *greater in L2*. — [PMC11111515 (production benefits modulated by language experience)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11111515/); [Waterloo lab PDF](https://uwaterloo.ca/memory-attention-cognition-lab/sites/default/files/uploads/files/zhou21.pdf)
- Hebrew speakers learning Esperanto words with vs without vocal production (2022, *Language Teaching Research*). The results snippet was not retrieved. — [IUCC record](https://cris.iucc.ac.il/en/publications/the-effect-of-vocal-production-on-vocabulary-learning-in-a-second/)
- A study on vocalisation and learning 90 verb–noun collocations exists (results not retrieved). — [researchmap PDF](https://researchmap.jp/Hashizaki/published_papers/44456234/attachment_file.pdf)
- Production effect mechanism (distinctiveness): words read aloud stand out vs silent ones. Reviewed in *Current Directions in Psychological Science*. — [MacLeod & Bodner 2017](https://journals.sagepub.com/doi/10.1177/0963721417691356)
- Carpenter & Olson (2012), JEP:LMC 38(1), 92–101: Swahili words were **not** learned better from pictures than from translations in Experiments 1–3, due to overconfidence. When overconfidence was eliminated by retrieval practice or warnings, pictures outperformed translations. — [Princeton record](https://collaborate.princeton.edu/en/publications/is-a-picture-really-worth-a-thousand-words-evaluating-contributio/)
- Lavoie (2016), cited in the word-card synthesis: pairing words with pictures supported learning, consistent with dual coding. — [Frontiers 2022 synthesis](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2022.984211/full)

### Inferences
- Answering the production card aloud combines retrieval practice, the production effect and pronunciation practice. That is a strong design match for a speaking goal.
- Also have learners *say the phrase aloud* on the recognition card after hearing TTS (shadowing). It's cheap, and the production effect is larger in L2 per the cited study.
- TTS audio on both cards is sensible. Russian speakers often misjudge English stress and reduced forms, so hearing the natural chunk prosody matters for spoken fluency. This is an inference; no specific effect size was retrieved.
- Images: optional, only for concrete phrases. They are not worth AI-generating for abstract chunks. If used, keep retrieval before revealing to avoid illusion of knowing.
- Whisper-based checking is strict about form. Be aware that ASR error on accented speech could produce false "Again" grades, which would bias FSRS. Consider letting the user override ("I said it right") and logging disagreements.

### Gaps
- No meta-analysis found on picture vs translation for L2 vocabulary in this session.
- No direct study found on TTS audio added to flashcards vs text-only for adult L2 vocabulary retention.
- No study found on ASR-checked spoken flashcard production vs self-grading.

## 6. How many new items/day; massed vs spaced in the first session; context sentences vs decontextualized cards

### Takeaway
There is **no research-established optimum for new items per day**. The answer depends on available time, because review load grows with new-card rate. Evidence does support (a) several retrievals of a new item in the first session (Nakata 2017: 5–7 better than 1–3), with spacing between them inside the session, and (b) spacing across days. Studies of set size suggest larger sets (which naturally space repetitions) are at least as good as small sets (**MODERATE**). Context sentences help with use and meaning but are not proven to beat decontextualized pairs for form-meaning memory (**WEAK/CONTESTED**).

### Cited Findings
- Nakata (2017): 5–7 within-session retrievals > 1–3, but a single retrieval is most time-efficient. — [Cambridge SSLA](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/does-repeated-practice-make-perfect-the-effects-of-withinsession-repeated-retrieval-on-second-language-vocabulary-learning/F14BA8A576CD2563D14CEA46E35D842E)
- Nakata & Webb (2016), SSLA 38(3), 523–552: part vs whole learning (smaller vs larger blocks). Nakata's dissertation-level finding: larger blocks are better when spacing is confounded, with no difference when spacing is equated. Set size matters mainly through the spacing it produces. — [Cambridge SSLA](https://resolve-he.cambridge.org/core/journals/studies-in-second-language-acquisition/article/does-studying-vocabulary-in-smaller-sets-increase-learning/E17B75ABAE1300734AF014C363D59FBC); [LINGUIST List dissertation abstract](https://listserv.linguistlist.org/pipermail/linguist/2013-September/065329.html)
- Word-card synthesis: the three massed-learning studies showed large effects. The authors recommend massed learning on first exposure, then spaced retrieval. Time on cards correlated weakly and non-significantly with gains (rs = .396, p = .161, n = 14). More proficient learners gained more. — [Frontiers 2022](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2022.984211/full)
- Kim & Webb (2022): short spacing equals long spacing on immediate tests but loses on delayed tests. First-session cramming looks good at first but is not durable. — [BL record](https://eld.bl.uk/catalog/100152978253_0x000001)
- FSRS workload: each new card produces a recurring review load that scales with desired retention. The FSRS simulator exists to estimate daily load. — [FSRS wiki](https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-optimal-retention); [Anki forum simulator](https://forums.ankiweb.net/t/fsrs-desired-retention-simulator/70490.md)

### Inferences
- 10 new phrases/day = 20 new cards/day (two directions). In steady state this typically means roughly 100–200 reviews/day at R = 0.9 (rough rule of thumb; run the FSRS simulator on real parameters). Spoken production takes longer per card than tapping, so 10/day may be too heavy for a casual Telegram user. Offer 5/10/15 presets and auto-throttle new cards when the review backlog exceeds a time budget (e.g., 15–20 min/day). The research supports adapting to time; it does not support any specific number.
- First session: introduce a new phrase (audio + meaning + example), then do 2–3 short-lag retrievals inside the same session, interleaved with other items (e.g., after 4–8 other cards). Don't rely on a single exposure before the next-day review. This is grounded in Nakata 2017 and the "massed first, then spaced" recommendation.
- Production unlock "the next day": a reasonable compromise that avoids immediately failing a hard productive recall. But Nakata 2017 suggests multiple retrievals in session 1 help. Consider allowing one *scaffolded* production attempt on day 1 (e.g., first-letter hint or after hearing TTS) without counting it as an FSRS review, then start the FSRS production card the next day. Note the 2024 JEP:LMC finding that production helps early but can hurt with more training (contested).
- Example sentences: keep them on the back of the card or as a secondary step, not as the main cue. For production RU→EN, the cue should be the Russian *meaning of the chunk* (optionally in a short Russian situational context). The target should be the English chunk, not a full sentence, to keep retrieval focused and ASR checking reliable. Optionally rotate several AI example sentences over time to support varied encoding (inference; not tested here).

### Gaps
- No empirical study found giving an optimal new-words-per-day number for adult L2 learners; claims like "10–20 words/day" in popular sources are not research-based.
- Not retrieved: studies directly comparing context-sentence flashcards vs bare pairs (e.g., Prince 1996; Webb 2007 on single vs multiple contexts). Recollection is that decontextualized pairs give faster form-meaning learning while context supports use. **Not verified in this session.**
- Not verified: Nation's guidance that word cards are effective for initial form-meaning learning and should be complemented by meaning-focused input/output (Nation's "four strands"). It is well known but was not re-fetched here.
