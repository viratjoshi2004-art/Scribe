import { useEffect, useRef, useState } from 'react'
import './App.css'
import { checkReviewContent } from './utils/contentFilter'

const STORAGE_KEY = 'scribe-reading-lists'
const REVIEW_STORAGE_KEY = 'scribe-book-reviews'
const READING_LISTS = [
  { id: 'want-to-read', label: 'Want to Read' },
  { id: 'currently-reading', label: 'Currently Reading' },
  { id: 'completed', label: 'Completed' },
]

function readSavedBooks() {
  try {
    const storedBooks = window.localStorage.getItem(STORAGE_KEY)
    if (!storedBooks) return { books: [], error: '' }

    const books = JSON.parse(storedBooks)
    if (
      !Array.isArray(books) ||
      books.some((book) =>
        !book ||
        typeof book.id !== 'string' ||
        typeof book.title !== 'string' ||
        !READING_LISTS.some((list) => list.id === book.status),
      )
    ) {
      throw new Error('Invalid saved reading lists')
    }

    return { books, error: '' }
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

function getBookId(book) {
  return book.key || `${book.title || 'Untitled'}::${book.author_name?.[0] || 'Unknown author'}`
}

function BookCover({ coverId, title }) {
  const [hasError, setHasError] = useState(false)

  if (!coverId || hasError) {
    return (
      <div className="book-cover-placeholder" role="img" aria-label="Cover unavailable">
        <span className="placeholder-mark" aria-hidden="true">S</span>
        <span className="placeholder-title">A story<br />awaits</span>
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
  const [savedBooks, setSavedBooks] = useState(initialSavedBooks.books)
  const [savedReviews, setSavedReviews] = useState(initialSavedReviews.reviews)
  const [reviewDrafts, setReviewDrafts] = useState({})
  const [reviewWarnings, setReviewWarnings] = useState({})
  const [storageError, setStorageError] = useState(
    [initialSavedBooks.error, initialSavedReviews.error].filter(Boolean).join(' '),
  )
  const [activeShelf, setActiveShelf] = useState('search')
  const [selectedStatuses, setSelectedStatuses] = useState({})
  const activeRequest = useRef(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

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
      status,
    }

    updateSavedBooks((currentBooks) =>
      currentBooks.some((currentBook) => currentBook.id === id)
        ? currentBooks
        : [...currentBooks, savedBook],
    )
  }

  function changeBookStatus(id, status) {
    updateSavedBooks((currentBooks) =>
      currentBooks.map((book) => book.id === id ? { ...book, status } : book),
    )
  }

  function removeBook(id) {
    updateSavedBooks((currentBooks) => currentBooks.filter((book) => book.id !== id))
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

  async function searchBooks(event, searchTerm = query) {
    event?.preventDefault()
    const trimmedQuery = searchTerm.trim()
    if (!trimmedQuery) return

    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setQuery(trimmedQuery)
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
      }))
    : books

  return (
    <main className="scribe-app">
      <header className="site-header">
        <a className="brand" href="#" aria-label="Scribe home">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M7 5.5h11.5A6.5 6.5 0 0 1 25 12v14H13.5A6.5 6.5 0 0 0 7 19.5v-14Z" />
              <path d="M7 5.5v14a6.5 6.5 0 0 1 6.5 6.5" />
              <path d="M12 10h8M12 14h8" />
            </svg>
          </span>
          <span>scribe</span>
        </a>
        <span className="header-note">A little more well-read, every day.</span>
      </header>

      <section className="hero-section" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span /> YOUR NEXT CHAPTER STARTS HERE</p>
          <h1 id="hero-title">Find a book<br />worth <em>getting lost in.</em></h1>
          <p className="hero-description">
            Search millions of books, uncover new favorites, and follow your
            curiosity wherever it leads.
          </p>

          <form className="search-form" onSubmit={searchBooks} role="search">
            <svg className="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.2 4.2" />
            </svg>
            <input
              aria-label="Search books"
              type="search"
              placeholder="Try “The Great Gatsby” or “science fiction”"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="submit" disabled={isLoading || !query.trim()}>
              Find a book
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <div className="popular-searches">
            <span>Try exploring</span>
            {['The Night Circus', 'Design', 'Jane Austen'].map((term) => (
              <button key={term} type="button" onClick={() => searchBooks(null, term)}>
                {term}
              </button>
            ))}
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-sparkle sparkle-one">✳</div>
          <div className="art-sparkle sparkle-two">✦</div>
          <div className="book-stack">
            <div className="art-book book-back">
              <span className="book-back-line" />
              <span className="book-back-title">THE<br />WILD<br />PLACES</span>
            </div>
            <div className="art-book book-middle">
              <span className="book-middle-title">A FIELD<br />GUIDE TO<br />WONDER</span>
              <span className="book-middle-flower">✿</span>
            </div>
            <div className="art-book book-front">
              <span className="book-front-title">THE<br />ART OF<br />NOTICING</span>
              <span className="book-front-rule" />
              <span className="book-front-author">M. WILDER</span>
              <span className="book-front-flower">✿</span>
            </div>
          </div>
          <div className="art-caption">For the love<br />of a good story.</div>
        </div>
        <div className="hero-bottom-line" />
      </section>

      <section className="results-section" aria-live="polite">
        <div className="results-heading">
          <div>
            <p className="eyebrow results-eyebrow">
              {activeList ? 'YOUR READING LISTS' : searchedQuery ? 'THE BOOKSHELF' : 'A WORLD OF STORIES'}
            </p>
            <h2>
              {activeList
                ? activeList.label
                : searchedQuery
                ? <>Results for <span>“{searchedQuery}”</span></>
                : 'Something for every reader'}
            </h2>
          </div>
          {visibleBooks.length > 0 && (
            <span className="result-count">{visibleBooks.length} books</span>
          )}
        </div>

        <div className="shelf-tabs" role="tablist" aria-label="Reading lists">
          <button
            id="tab-search"
            className="shelf-tab"
            type="button"
            role="tab"
            aria-selected={activeShelf === 'search'}
            aria-controls="reading-panel"
            onClick={() => setActiveShelf('search')}
          >
            Search Results
            {books.length > 0 && <span className="tab-count">{books.length}</span>}
          </button>
          {READING_LISTS.map((list) => {
            const count = savedBooks.filter((book) => book.status === list.id).length
            return (
              <button
                id={`tab-${list.id}`}
                className="shelf-tab"
                key={list.id}
                type="button"
                role="tab"
                aria-selected={activeShelf === list.id}
                aria-controls="reading-panel"
                onClick={() => setActiveShelf(list.id)}
              >
                {list.label}
                <span className="tab-count">{count}</span>
              </button>
            )
          })}
        </div>

        <div
          id="reading-panel"
          className="shelf-panel"
          role="tabpanel"
          aria-labelledby={activeList ? `tab-${activeList.id}` : 'tab-search'}
          tabIndex="0"
        >
          {storageError && <p className="storage-message" role="alert">{storageError}</p>}

          {!activeList && isLoading && (
            <p className="status-message" role="status">
              <span className="loading-spinner" aria-hidden="true" />
              Finding your next favorite…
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
              <span className="shelf-star" aria-hidden="true">✳</span>
              <p>Your next favorite is out there.</p>
              <span>Search above to find it.</span>
            </div>
          )}
          {activeList && visibleBooks.length === 0 && (
            <div className="empty-shelf">
              <span className="shelf-star" aria-hidden="true">✳</span>
              <p>No books in {activeList.label} yet.</p>
              <span>Search for a book and save it here.</span>
            </div>
          )}

          {visibleBooks.length > 0 && (
            <div className="book-grid">
              {visibleBooks.map((book, index) => {
                const title = book.title || 'Untitled'
                const id = getBookId(book)
                const savedBook = savedBooksById.get(id)
                const selectedStatus = savedBook?.status || selectedStatuses[id] || READING_LISTS[0].id

                return (
                  <article className="book-card" key={`${id}-${index}`}>
                    <div className="cover-wrap">
                      <BookCover coverId={book.cover_i} title={title} />
                    </div>
                    <div className="book-details">
                      <h3>{title}</h3>
                      <p className="book-author">{book.author_name?.[0] || 'Unknown author'}</p>
                      <p className="book-year">
                        {book.first_publish_year || 'Publication year unknown'}
                      </p>
                    </div>
                    <div className="book-actions">
                      <select
                        aria-label={`Reading list for ${title}`}
                        value={selectedStatus}
                        onChange={(event) => {
                          if (savedBook) {
                            changeBookStatus(id, event.target.value)
                          } else {
                            setSelectedStatuses((current) => ({
                              ...current,
                              [id]: event.target.value,
                            }))
                          }
                        }}
                      >
                        {READING_LISTS.map((list) => (
                          <option key={list.id} value={list.id}>{list.label}</option>
                        ))}
                      </select>
                      {savedBook ? (
                        <button
                          className="remove-book-button"
                          type="button"
                          onClick={() => removeBook(id)}
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          className="save-book-button"
                          type="button"
                          onClick={() => saveBook(book, selectedStatus)}
                        >
                          Save book
                        </button>
                      )}
                    </div>
                    {activeList && savedBook && (
                      <div className="book-review">
                        {savedReviews[id] && (
                          <div className="saved-review">
                            <span className="review-label">Your review</span>
                            <p>{savedReviews[id]}</p>
                          </div>
                        )}
                        <form onSubmit={(event) => saveReview(event, id)}>
                          <label htmlFor={`review-${id}`}>Write a review</label>
                          <textarea
                            id={`review-${id}`}
                            value={reviewDrafts[id] || ''}
                            onChange={(event) => {
                              setReviewDrafts((current) => ({
                                ...current,
                                [id]: event.target.value,
                              }))
                              setReviewWarnings((current) => ({ ...current, [id]: '' }))
                            }}
                            rows="3"
                          />
                          {reviewWarnings[id] && (
                            <p className="review-warning" role="alert">{reviewWarnings[id]}</p>
                          )}
                          <button type="submit">Save review</button>
                        </form>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <footer className="site-footer">
        <span className="footer-brand">scribe</span>
        <span>Made for curious minds.</span>
        <a href="https://openlibrary.org/" target="_blank" rel="noreferrer">
          Books from Open Library <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </main>
  )
}

export default App
