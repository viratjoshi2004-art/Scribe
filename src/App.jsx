import { useEffect, useRef, useState } from 'react'
import './App.css'
import { checkReviewContent } from './utils/contentFilter'

const STORAGE_KEY = 'scribe_reading_list'
const LEGACY_STORAGE_KEY = 'scribe-reading-lists'
const REVIEW_STORAGE_KEY = 'scribe-book-reviews'
const RATING_STORAGE_KEY = 'scribe-book-ratings'
const ANNUAL_READING_GOAL = 12
const SHELF_STATUS = {
  WANT_TO_READ: 'want-to-read',
  CURRENTLY_READING: 'currently-reading',
  COMPLETED: 'completed',
}
const READING_LISTS = [
  { id: SHELF_STATUS.WANT_TO_READ, label: 'Want to Read' },
  { id: SHELF_STATUS.CURRENTLY_READING, label: 'Currently Reading' },
  { id: SHELF_STATUS.COMPLETED, label: 'Completed' },
]

function ShelfIcon({ type }) {
  if (type === 'discover') {
    return (
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="8.8" cy="8.8" r="5.6" />
        <path d="m13 13 3.5 3.5" />
      </svg>
    )
  }

  if (type === SHELF_STATUS.WANT_TO_READ) {
    return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 3.5h10v13l-5-3-5 3v-13Z" /></svg>
  }

  if (type === SHELF_STATUS.CURRENTLY_READING) {
    return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 4.5h5a3 3 0 0 1 3 3v9a3 3 0 0 0-3-3h-5v-9ZM16.5 4.5h-5v12a3 3 0 0 1 3-3h2v-9Z" /></svg>
  }

  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4 10 4 4 8-8" /><path d="M17 10a7 7 0 1 1-2-4.9" /></svg>
}

function normalizeShelfStatus(status) {
  const normalizedStatus = String(status ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-')
  return READING_LISTS.find((list) => list.id === normalizedStatus)?.id
}

function readSavedBooks() {
  try {
    const storedBooks = window.localStorage.getItem(STORAGE_KEY)
      || window.localStorage.getItem(LEGACY_STORAGE_KEY)
    if (!storedBooks) return { books: [], error: '' }

    const books = JSON.parse(storedBooks)
    if (
      !Array.isArray(books) ||
      books.some((book) =>
        !book ||
        typeof book.id !== 'string' ||
        typeof book.title !== 'string' ||
        !normalizeShelfStatus(book.status),
      )
    ) {
      throw new Error('Invalid saved reading lists')
    }

    return {
      books: books.map((book) => ({ ...book, status: normalizeShelfStatus(book.status) })),
      error: '',
    }
  } catch {
    return {
      books: [],
      error: 'Saved reading lists could not be loaded. Saving a book will replace the unavailable data.',
    }
  }
}

function readSavedReviews() {
  try {
    const storedReviews = window.localStorage.getItem(REVIEW_STORAGE_KEY)
    if (!storedReviews) return { reviews: {}, error: '' }

    const reviews = JSON.parse(storedReviews)
    if (
      !reviews ||
      typeof reviews !== 'object' ||
      Array.isArray(reviews) ||
      Object.values(reviews).some((review) => typeof review !== 'string')
    ) {
      throw new Error('Invalid saved reviews')
    }

    return { reviews, error: '' }
  } catch {
    return {
      reviews: {},
      error: 'Saved reviews could not be loaded. Saving a review will replace the unavailable data.',
    }
  }
}

function readSavedRatings() {
  try {
    const storedRatings = window.localStorage.getItem(RATING_STORAGE_KEY)
    if (!storedRatings) return { ratings: {}, error: '' }

    const ratings = JSON.parse(storedRatings)
    if (
      !ratings ||
      typeof ratings !== 'object' ||
      Array.isArray(ratings) ||
      Object.values(ratings).some((rating) => !Number.isInteger(rating) || rating < 1 || rating > 5)
    ) {
      throw new Error('Invalid saved ratings')
    }

    return { ratings, error: '' }
  } catch {
    return {
      ratings: {},
      error: 'Saved ratings could not be loaded. Saving a rating will replace the unavailable data.',
    }
  }
}

function getBookId(book) {
  return book.key || `${book.title || 'Untitled'}::${book.author_name?.[0] || 'Unknown author'}`
}

function BookCover({ coverId, title, author }) {
  const [hasError, setHasError] = useState(false)

  if (!coverId || hasError) {
    return (
      <div className="book-cover-placeholder" role="img" aria-label={`Cover unavailable: ${title} by ${author}`}>
        <span className="placeholder-rule" aria-hidden="true" />
        <span className="placeholder-title">{title}</span>
        <span className="placeholder-author">{author}</span>
        <span className="placeholder-rule placeholder-rule-short" aria-hidden="true" />
      </div>
    )
  }

  return (
    <img
      className="book-cover"
      src={`https://covers.openlibrary.org/b/id/${coverId}-M.jpg`}
      alt={`Cover of ${title}`}
      loading="lazy"
      onError={() => setHasError(true)}
    />
  )
}

function App() {
  const [query, setQuery] = useState('')
  const [books, setBooks] = useState([])
  const [searchedQuery, setSearchedQuery] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [initialSavedBooks] = useState(readSavedBooks)
  const [initialSavedReviews] = useState(readSavedReviews)
  const [initialSavedRatings] = useState(readSavedRatings)
  const [savedBooks, setSavedBooks] = useState(initialSavedBooks.books)
  const [savedReviews, setSavedReviews] = useState(initialSavedReviews.reviews)
  const [savedRatings, setSavedRatings] = useState(initialSavedRatings.ratings)
  const [reviewDrafts, setReviewDrafts] = useState({})
  const [reviewWarnings, setReviewWarnings] = useState({})
  const [storageError, setStorageError] = useState(
    [initialSavedBooks.error, initialSavedReviews.error, initialSavedRatings.error].filter(Boolean).join(' '),
  )
  const [activeShelf, setActiveShelf] = useState('search')
  const [selectedStatuses, setSelectedStatuses] = useState({})
  const [selectedBook, setSelectedBook] = useState(null)
  const activeRequest = useRef(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

  useEffect(() => {
    if (!selectedBook) return undefined

    function closeOnEscape(event) {
      if (event.key === 'Escape') setSelectedBook(null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedBook])

  function updateSavedBooks(update) {
    const updatedBooks = update(savedBooks)
    setSavedBooks(updatedBooks)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedBooks))
      setStorageError('')
    } catch {
      setStorageError('Your reading lists could not be saved in this browser.')
    }
  }

  function saveBook(book, status) {
    const id = getBookId(book)
    const savedBook = {
      id,
      title: book.title || 'Untitled',
      author: book.author_name?.[0] || 'Unknown author',
      first_publish_year: book.first_publish_year || null,
      cover_i: book.cover_i || null,
      number_of_pages_median: book.number_of_pages_median || null,
      status,
    }

    updateSavedBooks((currentBooks) =>
      currentBooks.some((currentBook) => currentBook.id === id)
        ? currentBooks.map((currentBook) => currentBook.id === id ? { ...currentBook, status } : currentBook)
        : [...currentBooks, savedBook],
    )
  }

  function changeBookStatus(id, status) {
    updateSavedBooks((currentBooks) =>
      currentBooks.map((book) => book.id === id ? { ...book, status } : book),
    )
  }

  function updateBookRating(id, rating) {
    const updatedRatings = { ...savedRatings, [id]: rating }
    try {
      window.localStorage.setItem(RATING_STORAGE_KEY, JSON.stringify(updatedRatings))
      setSavedRatings(updatedRatings)
      setStorageError('')
    } catch {
      setStorageError('Your ratings could not be saved in this browser.')
    }
  }

  function saveReview(event, id) {
    event.preventDefault()
    const review = (reviewDrafts[id] || '').trim()

    if (!review) {
      setReviewWarnings((current) => ({ ...current, [id]: 'Write a review before saving.' }))
      return
    }

    if (checkReviewContent(review)) {
      setReviewWarnings((current) => ({
        ...current,
        [id]: 'This review contains blocked profanity, abusive language, or spam. Edit it before saving.',
      }))
      return
    }

    const updatedReviews = { ...savedReviews, [id]: review }
    try {
      window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(updatedReviews))
      setSavedReviews(updatedReviews)
      setReviewDrafts((current) => ({ ...current, [id]: '' }))
      setReviewWarnings((current) => ({ ...current, [id]: '' }))
      setStorageError('')
    } catch {
      setStorageError('Your reviews could not be saved in this browser.')
    }
  }

  async function searchBooks(event) {
    event?.preventDefault()
    const trimmedQuery = query.trim()
    if (!trimmedQuery) return

    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setSearchedQuery(trimmedQuery)
    setActiveShelf('search')
    setBooks([])
    setError('')
    setIsLoading(true)

    try {
      const response = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(trimmedQuery)}`,
        { signal: controller.signal },
      )

      if (!response.ok) {
        throw new Error('We couldn’t reach the book catalog. Please try again.')
      }

      const data = await response.json()
      if (!Array.isArray(data.docs)) {
        throw new Error('The book catalog returned an unexpected response.')
      }

      if (controller.signal.aborted) return
      setBooks(data.docs.slice(0, 24))
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(requestError.message || 'Something went wrong. Please try again.')
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }

  const savedBooksById = new Map(savedBooks.map((book) => [book.id, book]))
  const activeList = READING_LISTS.find((list) => list.id === activeShelf)
  const visibleBooks = activeList
    ? savedBooks
      .filter((book) => book.status === activeShelf)
      .map((book) => ({
        key: book.id,
        title: book.title,
        author_name: [book.author],
        first_publish_year: book.first_publish_year,
        cover_i: book.cover_i,
        number_of_pages_median: book.number_of_pages_median,
      }))
    : books
  const completedCount = savedBooks.filter((book) => book.status === SHELF_STATUS.COMPLETED).length
  const selectedBookId = selectedBook ? getBookId(selectedBook) : ''
  const savedSelectedBook = selectedBook ? savedBooksById.get(selectedBookId) : null
  const selectedBookStatus = savedSelectedBook?.status || selectedStatuses[selectedBookId] || ''
  const selectedAuthor = selectedBook?.author_name?.[0] || 'Unknown author'
  const selectedTitle = selectedBook?.title || 'Untitled'
  const selectedCover = savedSelectedBook?.cover_i || selectedBook?.cover_i
  const selectedYear = selectedBook?.first_publish_year || savedSelectedBook?.first_publish_year
  const selectedPages = selectedBook?.number_of_pages_median || savedSelectedBook?.number_of_pages_median

  return (
    <div className="scribe-app">
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#" aria-label="Scribe home">
            <span className="brand-icon" aria-hidden="true">
              <svg viewBox="0 0 20 20" fill="none">
                <path d="M3.5 3.5h7a4 4 0 0 1 4 4v9h-7a4 4 0 0 0-4 0v-13Z" />
                <path d="M3.5 3.5v13a4 4 0 0 1 4 0M7 7h4M7 10h4" />
              </svg>
            </span>
            <span>Scribe</span>
          </a>
          <form className="search-form" onSubmit={searchBooks} role="search">
            <svg className="search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="8.8" cy="8.8" r="5.6" />
              <path d="m13 13 3.5 3.5" />
            </svg>
            <input
              aria-label="Search books"
              type="search"
              placeholder="Search books, authors, or subjects"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="submit" disabled={isLoading || !query.trim()}>
              Search
            </button>
          </form>
          <span className="active-shelf-badge">
            <span aria-hidden="true" />
            {activeList?.label || 'Discover'}
          </span>
        </div>
      </header>

      <div className="workspace-shell">
        <aside className="library-sidebar" aria-label="Your library">
          <div className="sidebar-heading">LIBRARY</div>
          <nav className="shelf-navigation" aria-label="Reading shelves">
            <button
              className="shelf-link"
              type="button"
              aria-current={activeShelf === 'search' ? 'page' : undefined}
              onClick={() => setActiveShelf('search')}
            >
              <ShelfIcon type="discover" />
              <span>Discover</span>
              <span className="shelf-count">{books.length}</span>
            </button>
            {READING_LISTS.map((list) => {
              const count = savedBooks.filter((book) => book.status === list.id).length
              return (
                <button
                  className="shelf-link"
                  type="button"
                  key={list.id}
                  aria-current={activeShelf === list.id ? 'page' : undefined}
                  onClick={() => setActiveShelf(list.id)}
                >
                  <ShelfIcon type={list.id} />
                  <span>{list.label}</span>
                  <span className="shelf-count">{count}</span>
                </button>
              )
            })}
          </nav>

          <section className="reading-goal" aria-label="Annual reading goal">
            <div className="goal-heading">Annual Reading Goal</div>
            <div className="goal-count">
              <strong>{completedCount}</strong>
              <span>of {ANNUAL_READING_GOAL} books</span>
            </div>
            <div
              className="goal-track"
              role="progressbar"
              aria-label="Books completed toward annual reading goal"
              aria-valuemin="0"
              aria-valuemax={ANNUAL_READING_GOAL}
              aria-valuenow={Math.min(completedCount, ANNUAL_READING_GOAL)}
            >
              <span style={{ width: `${Math.min((completedCount / ANNUAL_READING_GOAL) * 100, 100)}%` }} />
            </div>
          </section>
        </aside>

        <main className="catalog-main">
          <section className="results-section" aria-live="polite">
            <div className="results-heading">
              <div>
                <p className="eyebrow">{activeList ? 'YOUR LIBRARY' : 'BOOK CATALOG'}</p>
                <h1>
                  {activeList
                    ? activeList.label
                    : searchedQuery
                    ? <>Results for <span>“{searchedQuery}”</span></>
                    : 'Discover'}
                </h1>
              </div>
              {visibleBooks.length > 0 && (
                <span className="result-count">{visibleBooks.length} books</span>
              )}
            </div>

            <div
              className="shelf-panel"
              role="tabpanel"
              aria-label={activeList?.label || 'Discover'}
              tabIndex="0"
            >
              {storageError && <p className="storage-message" role="alert">{storageError}</p>}

              {!activeList && isLoading && (
                <p className="status-message" role="status">
                  <span className="loading-spinner" aria-hidden="true" />
                  Searching the catalog…
                </p>
              )}
              {!activeList && error && (
                <p className="status-message error-message" role="alert">{error}</p>
              )}
              {!activeList && !isLoading && !error && searchedQuery && books.length === 0 && (
                <p className="status-message">No books found. Try another title, author, or subject.</p>
              )}
              {!activeList && !searchedQuery && (
                <div className="empty-shelf">
                  <ShelfIcon type="discover" />
                  <p>Search the catalog to get started.</p>
                </div>
              )}
              {activeList && visibleBooks.length === 0 && (
                <div className="empty-shelf">
                  <ShelfIcon type={activeList.id} />
                  <p>No books in {activeList.label}.</p>
                </div>
              )}

              {visibleBooks.length > 0 && (
                <div className="book-grid">
                  {visibleBooks.map((book, index) => {
                    const title = book.title || 'Untitled'
                    const author = book.author_name?.[0] || 'Unknown author'
                    const id = getBookId(book)
                    const savedBook = savedBooksById.get(id)
                    const rating = savedRatings[id]

                    return (
                      <article
                        className="book-card"
                        key={`${id}-${index}`}
                        role="button"
                        tabIndex="0"
                        aria-label={`Open book details for ${title} by ${author}`}
                        onClick={() => setSelectedBook(book)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            setSelectedBook(book)
                          }
                        }}
                      >
                        <div className="cover-wrap">
                          <BookCover coverId={book.cover_i} title={title} author={author} />
                          {savedBook && (
                            <span className="saved-badge" aria-label="Saved to a reading shelf">
                              <ShelfIcon type={SHELF_STATUS.WANT_TO_READ} />
                            </span>
                          )}
                        </div>
                        <div className="book-details">
                          <h2>{title}</h2>
                          <p className="book-author">{author}</p>
                          <div className="book-metadata">
                            {book.first_publish_year && (
                              <span>First published {book.first_publish_year}</span>
                            )}
                            {book.number_of_pages_median && (
                              <span>{book.number_of_pages_median} pages</span>
                            )}
                          </div>
                          {rating && (
                            <span className="card-rating" aria-label={`Rated ${rating} out of 5`}>
                              <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                <path d="m8 1.5 1.95 3.95 4.36.63-3.15 3.07.74 4.34L8 11.44l-3.9 2.05.74-4.34-3.15-3.07 4.36-.63L8 1.5Z" />
                              </svg>
                              {rating}
                            </span>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          </section>
        </main>
      </div>

      {selectedBook && (
        <div className="drawer-layer">
          <button
            className="drawer-backdrop"
            type="button"
            aria-label="Close book details"
            onClick={() => setSelectedBook(null)}
          />
          <aside
            className="detail-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-title"
          >
            <div className="drawer-header">
              <span className="eyebrow">BOOK DETAILS</span>
              <button
                className="drawer-close"
                type="button"
                aria-label="Close book details"
                onClick={() => setSelectedBook(null)}
              >
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" />
                </svg>
              </button>
            </div>
            {storageError && <p className="storage-message" role="alert">{storageError}</p>}
            <div className="drawer-book">
              <div className="drawer-cover">
                <BookCover coverId={selectedCover} title={selectedTitle} author={selectedAuthor} />
              </div>
              <h2 id="detail-title">{selectedTitle}</h2>
              <p className="drawer-author">{selectedAuthor}</p>
              <div className="drawer-metadata">
                {selectedYear && <span>First published {selectedYear}</span>}
                {selectedPages && <span>{selectedPages} pages</span>}
              </div>
            </div>

            <section className="drawer-section">
              <label htmlFor="book-shelf">Reading shelf</label>
              <select
                id="book-shelf"
                value={selectedBookStatus}
                onChange={(event) => {
                  const { value } = event.target
                  if (savedSelectedBook) {
                    changeBookStatus(selectedBookId, value)
                  } else {
                    saveBook(selectedBook, value)
                    setSelectedStatuses((current) => ({ ...current, [selectedBookId]: value }))
                  }
                }}
              >
                {!savedSelectedBook && <option value="">Add to a shelf...</option>}
                {READING_LISTS.map((list) => (
                  <option key={list.id} value={list.id}>{list.label}</option>
                ))}
              </select>
            </section>

            <section className="drawer-section rating-section">
              <span className="drawer-label">Your rating</span>
              <div className="rating-control" role="group" aria-label="Rate this book from 1 to 5 stars">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    className={rating <= (savedRatings[selectedBookId] || 0) ? 'rating-star is-selected' : 'rating-star'}
                    key={rating}
                    type="button"
                    aria-label={`${rating} ${rating === 1 ? 'star' : 'stars'}`}
                    aria-pressed={savedRatings[selectedBookId] === rating}
                    onClick={() => updateBookRating(selectedBookId, rating)}
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="m8 1.5 1.95 3.95 4.36.63-3.15 3.07.74 4.34L8 11.44l-3.9 2.05.74-4.34-3.15-3.07 4.36-.63L8 1.5Z" />
                    </svg>
                  </button>
                ))}
                <span className="rating-value">
                  {savedRatings[selectedBookId] ? `${savedRatings[selectedBookId]} / 5` : 'Not rated'}
                </span>
              </div>
            </section>

            <section className="drawer-section review-section">
              <h3>Your review</h3>
              {savedReviews[selectedBookId] && (
                <p className="saved-review">{savedReviews[selectedBookId]}</p>
              )}
              <form onSubmit={(event) => saveReview(event, selectedBookId)}>
                <label htmlFor={`review-${selectedBookId}`}>
                  {savedReviews[selectedBookId] ? 'Update your review' : 'Write a review'}
                </label>
                <textarea
                  id={`review-${selectedBookId}`}
                  value={reviewDrafts[selectedBookId] || ''}
                  onChange={(event) => {
                    setReviewDrafts((current) => ({
                      ...current,
                      [selectedBookId]: event.target.value,
                    }))
                    setReviewWarnings((current) => ({ ...current, [selectedBookId]: '' }))
                  }}
                  rows="4"
                />
                {reviewWarnings[selectedBookId] && (
                  <p className="review-warning" role="alert">{reviewWarnings[selectedBookId]}</p>
                )}
                <button className="review-submit" type="submit">Save review</button>
              </form>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}

export default App
