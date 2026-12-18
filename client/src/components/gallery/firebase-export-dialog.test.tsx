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
  mocks.list.mockResolvedValue({ folders: [{ name: "andria", path: "andria" }, { name: "other", path: "other" }] });
  mocks.path.mockImplementation((folder: string, name: string, isPdf: boolean) => [folder, isPdf && !/\.pdf$/i.test(name) ? `${name}.pdf` : name].filter(Boolean).join("/"));
  mocks.upload.mockResolvedValue("https://example.test/photo.png");
  mocks.request.mockResolvedValue({});
  mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);

it("opens the only top-level folder after checking all root pages, but allows returning to the root", async () => {
  mocks.list.mockImplementation(async (_connection: unknown, path: string, token?: string) => {
    if (path === "" && !token) return { folders: [{ name: "andria", path: "andria" }], nextPageToken: "next" };
    return { folders: [] };
  });
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await waitFor(() => expect((screen.getByLabelText("Firebase folder") as HTMLInputElement).value).toBe("andria"));
  expect(mocks.list).toHaveBeenCalledWith(connection, "", "next");
  await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(connection, "andria"));
  fireEvent.click(await screen.findByRole("button", { name: ".. (parent folder)" }));
  await screen.findByRole("button", { name: "andria/" });
  expect((screen.getByLabelText("Firebase folder") as HTMLInputElement).value).toBe("");
  expect(screen.getByText("Selected: /")).toBeTruthy();
});

it("stays at the root when another top-level folder exists on a later page", async () => {
  mocks.list.mockImplementation(async (_connection: unknown, _path: string, token?: string) => token
    ? { folders: [{ name: "other", path: "other" }] }
    : { folders: [{ name: "andria", path: "andria" }], nextPageToken: "next" });
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await waitFor(() => expect(mocks.list).toHaveBeenCalledWith(connection, "", "next"));
  await waitFor(() => expect(screen.queryByText("Loading folders...")).toBeNull());
  expect((screen.getByLabelText("Firebase folder") as HTMLInputElement).value).toBe("");
  expect(screen.getByText("Selected: /")).toBeTruthy();
});

it("does not overwrite a manually entered path while detecting the root folder", async () => {
  let finishListing!: (result: { folders: Array<{ name: string; path: string }> }) => void;
  mocks.list.mockReturnValueOnce(new Promise((resolve) => { finishListing = resolve; }));
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  const folderInput = await screen.findByLabelText("Firebase folder") as HTMLInputElement;
  fireEvent.change(folderInput, { target: { value: "manual/path" } });
  finishListing({ folders: [{ name: "andria", path: "andria" }] });
  await waitFor(() => expect(screen.queryByText("Loading folders...")).toBeNull());
  expect(folderInput.value).toBe("manual/path");
  expect(screen.getByText("Selected: /")).toBeTruthy();
});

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
  expect(mocks.path).toHaveBeenCalledWith("andria", "My product", false);
  expect(mocks.upload).toHaveBeenCalledWith(connection, "andria/My product", file);
  expect(mocks.request).toHaveBeenCalledWith("POST", "/api/products", expect.objectContaining({
    name: "My product", category_id: "2", storage_url: "https://example.test/photo.png", is_public: "false",
  }));
  expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["/api/products"] });
  view.unmount();
  expect(mocks.disconnect).toHaveBeenCalledWith(connection);
});

it("exports a PDF with an extension even when its product name has none", async () => {
  const pdf = new File(["pdf"], "plan.pdf", { type: "application/pdf" });
  const close = vi.fn();
  render(<FirebaseExportDialog {...props} file={pdf} onClose={close} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  await screen.findByText(/Firebase account/);
  fireEvent.change(screen.getByLabelText("Product name"), { target: { value: "Floor plan" } });
  fireEvent.change(screen.getByLabelText("Gallery category"), { target: { value: "1" } });
  await waitFor(() => expect((screen.getByRole("button", { name: "Export PDF" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(mocks.upload).toHaveBeenCalledWith(connection, "Floor plan.pdf", pdf);
  expect(mocks.request).toHaveBeenCalledWith("POST", "/api/products", expect.objectContaining({ name: "Floor plan", is_public: "false" }));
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

it("explains root listing permission errors rather than treating the bucket as empty", async () => {
  mocks.list.mockRejectedValueOnce(Object.assign(new Error("Firebase Storage: User does not have permission to access ''."), { code: "storage/unauthorized" }));
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Grant this Firebase account list permission");
  expect(screen.queryByText("No subfolders found.")).toBeNull();
});

it("reports an empty folder only after a successful listing", async () => {
  mocks.list.mockResolvedValueOnce({ folders: [] });
  render(<FirebaseExportDialog {...props} onClose={vi.fn()} />);
  fillConfig();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Google for Firebase" }));
  expect(await screen.findByText("No subfolders found.")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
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
