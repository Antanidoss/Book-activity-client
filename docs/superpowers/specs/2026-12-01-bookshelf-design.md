# Book catalogue shelf

Approved in conversation: replace large catalogue cards with the second mockup, a book shelf. Show two columns on phones and four to five on wide screens. Preserve complete covers, title links, ratings, sign-in/add flow and membership state. Keep the application's colours and English labels.

## Approaches

Compact horizontal cards favour scanning long titles; a vertical shelf favours browsing covers and fits more books per row. The user chose the shelf.

## Design

Use a responsive CSS grid: two columns by default, three at 768px, four at 992px, five at 1400px. Each item has a 2:3 cover area with object-fit: contain, a two-line title, one numeric rating with a star and count, and the existing add action or a non-interactive membership status. Remove card chrome and duplicate rating. Preserve keyboard focus and wrap action labels on narrow screens.

No API changes, new dependencies, filters, view switcher or changes to the shared add form. Real image proportions must remain intact; long titles must not widen the grid.
