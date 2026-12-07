# Public landing and training extension

Scope: public persuasion page at `/`, sign-in at `/login`, authenticated roles at `/app`. This is an extension of the approved application. No comp was approved. This retrospective brief records implemented route strategy; it does not imply a prior visual approval.

Audience: training organisers and learners. Explain the course-to-practice-to-feedback journey and make workspace entry clear. Evidence is the existing product and illustrative preview data, with no invented customer proof.

## Direction contract

**THESIS:** Show one connected learning journey through the three existing roles, with an interactive workspace preview as the practical explanation.

**OWN-WORLD:** Keep the approved charcoal, ivory and lime UI, local Inter/Space Grotesk, and tactile paper/cobalt artwork. Broaden the public composition while retaining dashboard anatomy.

**STORY:** Introduce the promise, let the visitor inspect each role, explain connected capabilities and workflow, answer practical questions, then offer workspace entry.

**FIRST VIEWPORT:** A sticky header sits above a split hero: large display copy and primary action on the left, the existing sculptural course art and a small pale note on the right. Mobile stacks the art below the copy.

**FORM:** Implemented as an editorial public page with a role-tab showcase, a pale feature explanation band, workflow and people sections, FAQs and a lime close. No form seed key was recorded; none is invented here.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Implemented behaviour and review state

The role preview supports arrow keys, Home and End. Feature and FAQ controls expose expanded state. The hero art has an entrance animation that is removed for reduced motion; no scroll-linked preview transition is implemented. The source includes mobile menu and responsive layout rules.

Operational additions retain the existing design: sessions and trainer-recorded attendance, scoped announcements, trainer learning plans and filtered reports/CSV. Workflow semantics belong to PRODUCT.md and API documentation rather than the visual system.

Final automated build and 27 tests passed according to the finish handoff. Browser localhost timed out, so no desktop/mobile render or click-through evidence was obtained. Reviewer disposition is `recapture`; visual quality and browser interaction remain unresolved. See `../design-qa.md` for the verification boundary.
