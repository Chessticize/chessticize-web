import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { SprintSession } from '@/components/puzzle-sprint/SprintSession'
import { getArrowDuelEloType } from '@/lib/sprint-config'
import { computeRefutationLine } from '@/lib/chess/refutation-line'
import { SPRINT_PUNISHMENT_STORAGE_KEY } from '@/lib/settings/sprint-punishment'

const mockStartSprint = vi.fn()
const mockGetNextPuzzles = vi.fn()
const mockSubmitResults = vi.fn()
const mockEndSprint = vi.fn()

vi.mock('@/hooks/useSprintApi', () => ({
  useSprintManager: () => ({
    startSprint: mockStartSprint,
    getNextPuzzles: mockGetNextPuzzles,
    submitResults: mockSubmitResults,
    endSprint: mockEndSprint,
    isLoading: false,
    error: null,
  }),
}))

vi.mock('@/lib/chess/refutation-line', () => ({ computeRefutationLine: vi.fn() }))

vi.mock('@/components/puzzle-sprint/ChessBoard', () => ({
  ChessBoard: ({ mode, fen, candidateMoves, onMoveChosen }: any) => (
    <div data-testid={mode === 'analysis' ? 'punishment-board' : 'chess-board'} data-fen={fen}>
      {mode === 'arrowduel' && candidateMoves && (
        <>
          <button data-testid="choose-blunder" onClick={() => onMoveChosen(candidateMoves[0], false)}>Blunder</button>
          <button data-testid="choose-correct" onClick={() => onMoveChosen(candidateMoves[1], true)}>Correct</button>
        </>
      )}
    </div>
  ),
}))

vi.mock('@/components/puzzle-sprint/SprintTimer', () => ({
  SprintTimer: ({ timeRemaining }: { timeRemaining: number }) => <div data-testid="sprint-timer">{timeRemaining}</div>,
}))

vi.mock('@/components/puzzle-sprint/PuzzleLoader', () => ({
  PuzzleLoader: () => <div data-testid="puzzle-loader">Loading...</div>,
}))

// 1.e4 e5 2.Qh5 Nc6 3.Bc4 — Black chooses between g6 and Nf6?? (Qxf7#).
const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
const puzzle = (id: string) => ({
  puzzle_id: id,
  fen: FEN,
  solution_moves: ['g7g6'],
  rating: 1500,
  themes: ['mateIn1'],
  sequence_in_sprint: 1,
  attempt_type: 'arrow_duel',
  bestMove: 'g7g6',
  blunderMove: 'g8f6',
  candidateMoves: ['g8f6', 'g7g6'],
})

function renderSprint() {
  return render(<SprintSession eloType={getArrowDuelEloType()} onExit={vi.fn()} onComplete={vi.fn()} />)
}

describe('Sprint punishment line (optional)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    mockStartSprint.mockResolvedValue({
      session_id: 'session-1',
      time_limit_seconds: 300,
      target_puzzles: 10,
      max_mistakes: 2,
      user_elo: { rating: 1500, rating_deviation: 50, is_provisional: false },
    })
    mockGetNextPuzzles.mockResolvedValue({ puzzles: [puzzle('p1'), puzzle('p2'), puzzle('p3')] })
    mockSubmitResults.mockResolvedValue({ processed_count: 1 })
    vi.mocked(computeRefutationLine).mockResolvedValue(['h5f7'])
  })

  it('is off by default: a wrong answer moves straight on', async () => {
    renderSprint()
    fireEvent.click(await screen.findByTestId('choose-blunder'))
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(screen.queryByTestId('sprint-punishment')).not.toBeInTheDocument()
    expect(computeRefutationLine).not.toHaveBeenCalled()
  })

  it('when on, plays the refutation of the wrong move and resumes on Continue', async () => {
    window.localStorage.setItem(SPRINT_PUNISHMENT_STORAGE_KEY, 'on')
    renderSprint()
    fireEvent.click(await screen.findByTestId('choose-blunder'))

    const panel = await screen.findByTestId('sprint-punishment')
    // Stockfish analyses the position after the losing move.
    expect(computeRefutationLine).toHaveBeenCalledWith('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')
    expect(await screen.findByTestId('punishment-line')).toHaveTextContent('Why Nf6 loses')
    expect(screen.getByTestId('punishment-line')).toHaveTextContent('Qxf7#')
    expect(panel).toBeInTheDocument()

    // The clock is paused during playback.
    const frozen = screen.getByTestId('sprint-timer').textContent
    await new Promise((resolve) => setTimeout(resolve, 1300))
    expect(screen.getByTestId('sprint-timer').textContent).toBe(frozen)

    fireEvent.click(screen.getByTestId('sprint-punishment-continue'))
    expect(screen.queryByTestId('sprint-punishment')).not.toBeInTheDocument()
    expect(await screen.findByTestId('choose-blunder')).toBeInTheDocument()
  })

  it('says so when no line is available, and still continues', async () => {
    window.localStorage.setItem(SPRINT_PUNISHMENT_STORAGE_KEY, 'on')
    vi.mocked(computeRefutationLine).mockResolvedValue([])
    renderSprint()
    fireEvent.click(await screen.findByTestId('choose-blunder'))
    expect(await screen.findByText('No punishment line available.')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('sprint-punishment-continue'))
    expect(await screen.findByTestId('choose-blunder')).toBeInTheDocument()
  })

  it('skips the playback when the mistake ends the sprint', async () => {
    window.localStorage.setItem(SPRINT_PUNISHMENT_STORAGE_KEY, 'on')
    mockStartSprint.mockResolvedValue({
      session_id: 'session-1',
      time_limit_seconds: 300,
      target_puzzles: 10,
      max_mistakes: 0,
      user_elo: { rating: 1500, rating_deviation: 50, is_provisional: false },
    })
    renderSprint()
    fireEvent.click(await screen.findByTestId('choose-blunder'))
    await new Promise((resolve) => setTimeout(resolve, 1200))
    expect(screen.queryByTestId('sprint-punishment')).not.toBeInTheDocument()
    expect(computeRefutationLine).not.toHaveBeenCalled()
  })
})
