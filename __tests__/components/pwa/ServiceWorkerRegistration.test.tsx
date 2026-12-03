import React from "react"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { vi } from "vitest"
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration"

class FakeWorker extends EventTarget {
  state = "installing"
  postMessage = vi.fn()
  install() {
    this.state = "installed"
    this.dispatchEvent(new Event("statechange"))
  }
}

function installFakeContainer(controller: object | null) {
  const registration = Object.assign(new EventTarget(), { waiting: null as FakeWorker | null, installing: null as FakeWorker | null, update: vi.fn().mockResolvedValue(undefined) })
  const container = Object.assign(new EventTarget(), { controller, register: vi.fn().mockResolvedValue(registration) })
  Object.defineProperty(navigator, "serviceWorker", { value: container, configurable: true })
  return { registration, container }
}

describe("ServiceWorkerRegistration", () => {
  const reload = vi.fn()
  beforeEach(() => {
    reload.mockClear()
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, configurable: true })
  })

  it("does nothing outside production builds", () => {
    const { container } = installFakeContainer(null)
    render(<ServiceWorkerRegistration />)
    expect(container.register).not.toHaveBeenCalled()
  })

  it("registers quietly on first install and never reloads on its own", async () => {
    const { container, registration } = installFakeContainer(null)
    render(<ServiceWorkerRegistration enabled />)
    await act(async () => {})
    expect(container.register).toHaveBeenCalledWith("/sw.js", { scope: "/" })
    const worker = new FakeWorker()
    registration.installing = worker
    act(() => {
      registration.dispatchEvent(new Event("updatefound"))
      worker.install()
      container.dispatchEvent(new Event("controllerchange"))
    })
    expect(screen.queryByTestId("pwa-update")).not.toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()
  })

  it("offers a reload when an update is waiting, and applies it on request", async () => {
    const { container, registration } = installFakeContainer({})
    render(<ServiceWorkerRegistration enabled />)
    await act(async () => {})
    const worker = new FakeWorker()
    registration.installing = worker
    act(() => {
      registration.dispatchEvent(new Event("updatefound"))
      worker.install()
    })
    const banner = screen.getByTestId("pwa-update")
    expect(banner).toHaveTextContent("A new version of Chessticize is available.")
    await userEvent.click(screen.getByRole("button", { name: "Reload" }))
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" })
    act(() => {
      container.dispatchEvent(new Event("controllerchange"))
    })
    expect(reload).toHaveBeenCalled()
  })

  it("shows a worker that was already waiting", async () => {
    const { registration, container } = installFakeContainer({})
    const waiting = new FakeWorker()
    waiting.state = "installed"
    registration.waiting = waiting
    container.register.mockResolvedValue(registration)
    render(<ServiceWorkerRegistration enabled />)
    expect(await screen.findByTestId("pwa-update")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByTestId("pwa-update")).not.toBeInTheDocument()
    expect(waiting.postMessage).not.toHaveBeenCalled()
  })
})
