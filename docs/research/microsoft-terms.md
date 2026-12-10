# Microsoft terms: what we may say, show and reuse

Result note for #559 (part of #182, epic #181). Pages read on 2026-12-04, from the sandbox, as plain HTML over HTTPS. Not legal advice (Assumption): every "what it means" line is our reading for planning, and a lawyer has not checked it.

## Short answer

1. **Names (Verified quotes below):** writing Microsoft product names in text is allowed when it is truthful, uses the full name, and does not suggest Microsoft backs us. Our own site and project names must not contain Microsoft names.
2. **Logos and product icons:** the trademark page says logos, icons and designs need an express license. We use none. The copyright page allows icons only inside training material about that product, which is a narrow reading we will not rely on.
3. **Screenshots:** allowed in documentation and tutorials only unaltered (resize only), whole (no crops), with no third party content and no identifiable people. We should not publish screenshots until we have a clear need.
4. **Quoting docs:** the Microsoft.com terms are personal and non-commercial and forbid copying and derivative works. Short quotes with attribution is our working rule, not something these pages grant. The Learn site terms page could not be read (see below).

## Pages read

| Page | Address | Read on | Page date |
| --- | --- | --- | --- |
| Microsoft Trademark and Brand Guidelines | https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks | 2026-12-04 | None shown on the page |
| Use of Microsoft copyrighted content | https://www.microsoft.com/en-us/legal/intellectualproperty/copyright/permissions | 2026-12-04 | None shown on the page |
| Microsoft Terms of Use | https://www.microsoft.com/en-us/legal/terms-of-use | 2026-12-04 | "Last Updated: February 7, 2022" |
| Microsoft Learn terms of use | https://learn.microsoft.com/en-us/legal/termsofuse | Not read in this session | Not yet known |

Learn is blocked from the sandbox (the egress proxy answered HTTP 403 again today). The Learn connector is not available in this session. The earlier note `docs/design/knowledge-base-and-tools.md` records the Learn terms as read verbatim ("personal and non-commercial use"), but this note does not re-verify that quote. Not yet known: the current wording and date of the Learn terms. Someone with a normal connection (the owner, on his PC) can read that page and add the quote here.

## 1. Names

Quotes from the Trademark and Brand Guidelines:

- "In general, wordmarks can be used to truthfully convey information about your product or service, as long as customers and the public will not be confused into believing Microsoft is affiliated with or endorses your product or service."
- Allowed: "Truthfully and accurately refer to Microsoft and its products and services."
- Allowed: "Use as adjectives before nouns." The page's examples are "Excel spreadsheets" and "Word documents".
- Not allowed without a license: "Don't use Microsoft's Brand Assets in the name of your business, product, service, app, domain name, social media account, other offering, or business indicator."
- Not allowed: "Don't imply an affiliation, endorsement, sponsorship, or approval with or by Microsoft."
- Not allowed: "Don't use Microsoft's Brand Assets as nouns or verbs."
- Not allowed: "Don't use Microsoft's Brand Assets more prominently than your own brand(s) or company name."
- Not allowed: "Don't use Microsoft's Brand Assets in the name of a user group, fan group, tech communities, or other organization name".
- Footnote: the page lists "Include a trademark footnote to give notice that you are using Microsoft's trademarks" as an allowed practice, with the wording "Microsoft, (list additional trademarks in alphabetical order) are trademarks of the Microsoft group of companies."
- The copyright page adds: "you must use the full name of the product."

What it means for us (Assumption):

- Writing "Intune", "Microsoft Entra Conditional Access" and similar in articles and records is fine when accurate. Use the full official name on first use.
- Use product names as adjectives ("Microsoft Intune policies"), not as verbs or nouns ("we Intune the laptops").
- Our site, domain, project and any social account must not contain a Microsoft product name. Today's name "M365" is a short form of a product name, so that is a risk for any public launch. Recommendation: pick a neutral public name before going public. This is a decision for the owner, not made here.
- Put an unofficial notice and a trademark footnote on every public page: independent, not affiliated with or endorsed by Microsoft.
- Our own brand must be at least as prominent as any Microsoft name. Titles like "Microsoft 365 escape room" read as naming a product, so prefer "An escape room about Microsoft 365".

## 2. Logos and icons

Quotes:

- Trademark page: "our logos, app and product icons, illustrations, photographs, videos, and designs can never be used without an express license."
- Trademark page: "Don't use Microsoft's logos, icons, or designs, in any manner."
- Copyright page, product icons: "You may use Microsoft product icons in training manuals or documentation about a Microsoft product. The use of the icon must be specific to the function of the icon within the Microsoft software. The icon may not be used as a graphical or design element. Icons cannot be modified or altered and must appear as they would within the Microsoft software."
- Copyright page, logos: "Microsoft logos may only be used in compliance with Microsoft trademark and brand guidelines. No other use is permitted."
- Terms of Use: "No logo, graphic, sound or image from any Microsoft website may be copied or retransmitted unless expressly permitted by Microsoft."

What it means for us (Assumption): no Microsoft logos, product icons, sounds or site graphics anywhere in the hub, the rooms or the tools. Draw our own neutral icons. The narrow "documentation about the product" allowance for icons is not worth relying on for a public site that also has games and tools.

## 3. Screenshots

Quotes from the copyright page:

- "You may not use screenshots of Microsoft product boot-up screens, opening screens, 'splash screens,' or screens from beta release products or other products that have not been commercially released."
- Other screenshots may be used "in advertising, in documentation (including educational brochures), in tutorial books, in videos, or on websites", and the page requires that you "Do not alter the screenshot except to resize it", "Do not use portions of screenshots", "Do not use screenshots that contain third-party content" and "Do not use screenshots that contain an image of an identifiable individual."
- Every allowed use also needs the four requirements on that page, including the statement "Used with permission from Microsoft."

What it means for us (Assumption):

- Screenshots are permitted in principle for guides, but only whole and unedited, which rules out cropping and blurring tenant names. Real tenant screens usually hold third party content (user names, tenant ids), so most real screenshots fail the rule.
- Rooms and guides should use text steps and our own simplified mock screens, not captures of Microsoft interfaces.
- Not yet known: whether a redrawn mock screen that imitates a Microsoft layout counts as copying design. The Terms of Use say "Elements of Microsoft websites are protected by trade dress, trademark, unfair competition, and other laws and may not be copied or imitated in whole or in part", which is about websites. Keep mocks visibly generic.

## 4. Quoting and reusing documents

Quotes from the Microsoft Terms of Use (last updated 7 February 2022):

- "Unless otherwise specified, the Services are for your personal and non-commercial use. You may not modify, copy, distribute, transmit, display, perform, reproduce, publish, license, create derivative works from, transfer, or sell any information, software, products or services obtained from the Services."
- Documents such as white papers and FAQs may be used if the notice appears, "use of such Documents from the Services is for informational and non-commercial or personal use only and will not be copied or posted on any network computer or broadcast in any media", and "no modifications of any Documents are made."
- "All content included in or made available through the Services, such as text, graphics, logos, icons, images, sounds, music, digital downloads, data compilation, software, and documents is the exclusive property of Microsoft or its content suppliers".

Quote from the copyright page, on linking: "Anyone, including a business, may link or point to articles on Microsoft websites for informational purposes, provided the material is available at no charge, it is not used for publication or sale outside of your company, and the pointer takes the user to the Microsoft page from which the material originates."

What it means for us (Assumption):

- Linking to Microsoft pages is the safe default. Every record keeps a source pin that links to the official page.
- Copying page text, even with attribution, is not granted by the website terms. We write our own words and keep direct quotes short, with the address and date. The "short quotes" part is our own policy (fair use style), not a permission found on these pages. Not yet known whether Microsoft treats short quotes as fine, so keep them rare.
- Docs that live in public GitHub repos with a stated licence (CC-BY-4.0 for the ones we checked) follow that licence instead. That is a separate question, covered in `docs/research/learn-public-coverage.md` and decision 0007. The Terms of Use say "unless explicitly covered by another license or agreement", which supports reading a repo licence as the governing one. This is still Assumption.
- The personal and non-commercial wording means a commercial product built on copied page text is not allowed. Our hub is free and original in wording, but "non-commercial" should be re-checked before any ads, paid tier or sponsorship.
- Fonts: "the fonts supplied with Microsoft products may not be modified, copied, or redistributed." We must not ship Segoe UI or other Microsoft fonts with the site. A system font stack is fine because the visitor's own device supplies the font.

## Open questions

- Not yet known: the current Learn terms wording and date. Needs a read from a machine that can reach Learn.
- Not yet known: whether the sibling "Microsoft Trademarks (PDF)" list contains any product we name, for example names that need a trademark symbol. The page links to it, and we did not read the PDF.
- Not yet known: whether Microsoft publishes separate rules for Microsoft Security or Entra product names. The page lists specific guidelines for Microsoft, Windows, Microsoft 365, Edge, Bing and Surface. We did not open those sub pages.
- Decision for the owner (recommendation above): choose a public name that does not contain a Microsoft product name before going public.
