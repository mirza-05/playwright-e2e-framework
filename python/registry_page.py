"""Page object for the Case Registry screen (Python suite)."""

from __future__ import annotations

from typing import Any

from playwright.sync_api import Locator, Page, expect


class RegistryPage:
    def __init__(self, page: Page) -> None:
        self.page = page
        form = page.get_by_role("form")
        self.record_number = form.get_by_label("Record number")
        self.facility = form.get_by_label("Facility")
        self.mechanism = form.get_by_label("Mechanism of injury")
        self.arrival_date = form.get_by_label("Arrival date")
        self.age = form.get_by_label("Age")
        self.severity_score = form.get_by_label("Severity score")
        self.status = form.get_by_label("Status")
        self.save_button = form.get_by_role("button", name="Save case")
        self.form_status = page.get_by_role("status")
        self.search_box = page.get_by_label("Search cases")
        self.result_count = page.locator("#result-count")

    def goto(self) -> None:
        self.page.goto("/")
        expect(self.page.get_by_role("heading", level=1, name="Case Registry")).to_be_visible()
        expect(self.result_count).not_to_be_empty()

    def fill_form(self, data: dict[str, Any]) -> None:
        """Fills only the fields present in `data`."""
        if "recordNumber" in data:
            self.record_number.fill(data["recordNumber"])
        if "facility" in data:
            self.facility.fill(data["facility"])
        if "mechanism" in data:
            self.mechanism.select_option(label=data["mechanism"])
        if "arrivalDate" in data:
            self.arrival_date.fill(data["arrivalDate"])
        if "age" in data:
            self.age.fill(str(data["age"]))
        if "severityScore" in data:
            self.severity_score.fill(str(data["severityScore"]))

    def save(self) -> None:
        self.save_button.click()

    def create_case(self, data: dict[str, Any]) -> None:
        self.fill_form(data)
        self.save()
        expect(self.form_status).to_have_text(f"Case {data['recordNumber']} saved.")

    def search(self, text: str) -> None:
        self.search_box.fill(text)

    def row_for(self, record_number: str) -> Locator:
        return self.page.locator("tbody").get_by_role("row").filter(
            has=self.page.get_by_role("rowheader", name=record_number, exact=True)
        )

    def open_for_edit(self, record_number: str) -> None:
        self.search(record_number)
        self.row_for(record_number).get_by_role("button", name=f"Edit {record_number}").click()
        expect(self.page.get_by_role("heading", name=f"Edit case {record_number}")).to_be_visible()

    def field_error(self, field: str) -> Locator:
        return self.page.locator(f"#{field}-error")
