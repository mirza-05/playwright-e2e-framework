"""UI tests for case entry, each verified against the API as well as the screen."""

from __future__ import annotations

from typing import Any, Callable

from playwright.sync_api import APIRequestContext, expect

from registry_page import RegistryPage

CaseFactory = Callable[..., dict[str, Any]]


def _find(api: APIRequestContext, record_number: str) -> dict[str, Any] | None:
    items = api.get("/api/cases", params={"q": record_number}).json()["items"]
    return next((item for item in items if item["recordNumber"] == record_number), None)


def test_case_entered_in_the_ui_is_stored_as_entered(
    registry_page: RegistryPage,
    api: APIRequestContext,
    case_data: CaseFactory,
    cleanup: Callable[[str], None],
) -> None:
    new_case = case_data(facility="Riverside Trauma Center", mechanism="Burn", age=7, severityScore=18)
    cleanup(new_case["recordNumber"])

    registry_page.create_case(new_case)
    registry_page.search(new_case["recordNumber"])

    row = registry_page.row_for(new_case["recordNumber"])
    expect(row).to_be_visible()
    expect(row.get_by_role("cell", name="Riverside Trauma Center")).to_be_visible()
    expect(registry_page.result_count).to_have_text("Showing 1 case")

    stored = _find(api, new_case["recordNumber"])
    assert stored is not None
    assert {key: stored[key] for key in new_case} == new_case
    assert stored["status"] == "Open"


def test_out_of_range_severity_shows_an_error_and_stores_nothing(
    registry_page: RegistryPage,
    api: APIRequestContext,
    case_data: CaseFactory,
    cleanup: Callable[[str], None],
) -> None:
    new_case = case_data(severityScore=76)
    cleanup(new_case["recordNumber"])

    registry_page.fill_form(new_case)
    registry_page.save()

    expect(registry_page.field_error("severityScore")).to_have_text(
        "Severity score must be a whole number from 1 to 75"
    )
    expect(registry_page.form_status).to_have_text("The case was not saved. Fix the highlighted fields.")
    assert _find(api, new_case["recordNumber"]) is None


def test_case_validated_in_the_ui_is_validated_in_the_api(
    registry_page: RegistryPage,
    api: APIRequestContext,
    create_case: CaseFactory,
) -> None:
    created = create_case()

    registry_page.page.reload()
    registry_page.open_for_edit(created["recordNumber"])
    registry_page.status.select_option(label="Validated")
    registry_page.save()

    expect(registry_page.form_status).to_have_text(f"Case {created['recordNumber']} saved.")
    assert api.get(f"/api/cases/{created['id']}").json()["status"] == "Validated"
