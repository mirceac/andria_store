import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FirebaseExportDialog } from "./firebase-export-dialog";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  list: vi.fn(),
  path: vi.fn(),
  upload: vi.fn(),
  request: vi.fn(),
  invalidate: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@/lib/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/firebase-storage")>(),
  connectFirebase: mocks.connect, disconnectFirebase: mocks.disconnect,
  prepareFirebase: () => ({}), discardFirebase: () => Promise.resolve(),
  listFirebaseFolders: mocks.list, firebaseImagePath: mocks.path, uploadFirebaseImage: mocks.upload,
}));
vi.mock("@/lib/queryClient", () => ({
  apiRequest: mocks.request, queryClient: { invalidateQueries: mocks.invalidate },
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

const file = new File(["image"], "photo.png", { type: "image/png" });
const categories = [
  { id: 1, name: "Art", parent_id: null, description: null, created_at: "" },
  { id: 2, name: "Photos", parent_id: 1, description: null, created_at: "" },
];
const config = {
  apiKey: "test-key", authDomain: "test.firebaseapp.com", projectId: "test",
  storageBucket: "test.firebasestorage.app", appId: "test-app",
};
const connection = { account: "user@example.test" };
const props = { file, categories, categoriesAvailable: true, userId: 7 };

function fillConfig() {
  fireEvent.change(screen.getByLabelText("Web API key"), { target: { value: config.apiKey } });
  fireEvent.change(screen.getByLabelText("Auth domain"), { target: { value: config.authDomain } });
  fireEvent.change(screen.getByLabelText("Project ID"), { target: { value: config.projectId } });
  fireEvent.change(screen.getByLabelText("Storage bucket"), { target: { value: config.storageBucket } });
  fireEvent.change(screen.getByLabelText("App ID"), { target: { value: config.appId } });
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.connect.mockResolvedValue(connection);
  mocks.disconnect.mockResolvedValue(undefined);
  mocks.list.mockResolvedValue({ folders: [{ name: "andria", path: "andria" }] });
  mocks.path.mockImplementation((folder: string, name: string) => [folder, name].filter(Boolean).join("/"));
  mocks.upload.mockResolvedValue("https://example.test/photo.png");
  mocks.request.mockResolvedValue({});
  mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);

it("signs in, navigates Firebase folders and saves an image in the selected database category", async () => {
  const close = vi.fn();
  const view = render(<FirebaseExportDialog {...props} onClose={close} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  expect(mocks.connect).toHaveBeenCalledWith(config, undefined);
  fireEvent.click(await screen.findByRole("button", { name: "andria/" }));
  await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(connection, "andria"));
  const nameInput = screen.getByLabelText("Product name") as HTMLInputElement;
  expect(nameInput.value).toBe("photo.png");
  fireEvent.change(nameInput, { target: { value: "  My product  " } });
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "2" } });
  await waitFor(() => expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Export image" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mocks.path).toHaveBeenCalledWith("andria", "My product");
  expect(mocks.upload).toHaveBeenCalledWith(connection, "andria/My product", file);
  expect(mocks.request).toHaveBeenCalledWith("POST", "/api/products", expect.objectContaining({
    name: "My product", category_id: "2", storage_url: "https://example.test/photo.png", is_public: "false",
  }));
  expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["/api/products"] });
  view.unmount();
  expect(mocks.disconnect).toHaveBeenCalledWith(connection);
});

it("requires a non-blank product name before uploading", async () => {
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "   " } });
  expect(screen.getByText("Enter a product name.")).toBeTruthy();
  expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(true);
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("prevents names that would change the path or be mistaken for another media type", async () => {
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "folder/photo.png" } });
  expect(screen.getByText(/Product names cannot contain/)).toBeTruthy();
  expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "photo.pdf" } });
  expect(screen.getByText(/without a PDF or video extension/)).toBeTruthy();
  expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(true);
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("reports an uncertain database save and prevents an immediate duplicate upload", async () => {
  mocks.request.mockRejectedValue(new Error("Connection lost"));
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "1" } });
  await waitFor(() => expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Export image" }));
  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(/Check Firebase at "photo.png" and your gallery/)).toBeTruthy();
  expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(true);
  expect(mocks.upload).toHaveBeenCalledOnce();
});

it("shows Firebase listing errors while allowing a manually entered path", async () => {
  mocks.list.mockRejectedValueOnce(new Error("Permission denied")).mockResolvedValueOnce({ folders: [] });
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Permission denied");
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Firebase folder"), { target: { value: "andria/private" } });
  expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(connection, "andria/private"));
  expect(screen.getByText("Selected: /andria/private")).toBeTruthy();
  await waitFor(() => expect((screen.getByRole("button", { name: "Export image" }) as HTMLButtonElement).disabled).toBe(false));
});

it("remembers editable configuration for the current app user only", async () => {
  const view = render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  view.unmount();
  const reopened = render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  expect((screen.getByLabelText("Project ID") as HTMLInputElement).value).toBe("test");
  fireEvent.change(screen.getByLabelText("Project ID"), { target: { value: "different-project" } });
  fireEvent.click(screen.getByLabelText("Remember configuration on this browser"));
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  expect(mocks.connect).toHaveBeenLastCalledWith({ ...config, projectId: "different-project" }, undefined);
  expect(localStorage.getItem("firebase-web-config-7")).toBeNull();
  reopened.unmount();
  render(<FirebaseExportDialog {...props} userId={8} onClose={vi.fn()} />);
  expect((screen.getByLabelText("Project ID") as HTMLInputElement).value).toBe("");
});

it("removes a saved configuration when remembering is disabled after a failed sign-in", async () => {
  mocks.connect.mockRejectedValueOnce(new Error("Popup closed"));
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Popup closed");
  expect(localStorage.getItem("firebase-web-config-7")).not.toBeNull();
  fireEvent.click(screen.getByLabelText("Remember configuration on this browser"));
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  expect(localStorage.getItem("firebase-web-config-7")).toBeNull();
});
