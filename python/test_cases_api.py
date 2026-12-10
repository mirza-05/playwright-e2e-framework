"""API tests for the cases endpoints, written with Playwright's Python request client."""

from __future__ import annotations

from typing import Any, Callable

import pytest
from playwright.sync_api import APIRequestContext

from case_data import iso_date

CaseFactory = Callable[..., dict[str, Any]]


def test_created_case_is_returned_and_can_be_read_back(api: APIRequestContext, create_case: CaseFactory) -> None:
    created = create_case(facility="Northfield Medical Center", severityScore=22)

    assert created["status"] == "Open"
    assert created["facility"] == "Northfield Medical Center"
    assert created["createdAt"] == created["updatedAt"]

    read_back = api.get(f"/api/cases/{created['id']}")
    assert read_back.status == 200
    assert read_back.json() == created


@pytest.mark.parametrize(
    ("overrides", "field", "message"),
    [
        ({"recordNumber": ""}, "recordNumber", "Record number is required"),
        ({"facility": "   "}, "facility", "Facility is required"),
        ({"mechanism": "Unknown"}, "mechanism", "Select a mechanism of injury"),
        ({"arrivalDate": iso_date(2)}, "arrivalDate", "Arrival date cannot be in the future"),
        ({"age": 121}, "age", "Age must be a whole number from 0 to 120"),
        ({"severityScore": 0}, "severityScore", "Severity score must be a whole number from 1 to 75"),
        ({"severityScore": 76}, "severityScore", "Severity score must be a whole number from 1 to 75"),
    ],
    ids=[
        "missing record number",
        "blank facility",
        "unknown mechanism",
        "future arrival date",
        "age above range",
        "severity below range",
        "severity above range",
    ],
)
def test_invalid_case_is_rejected(
    api: APIRequestContext,
    case_data: CaseFactory,
    cleanup: Callable[[str], None],
    overrides: dict[str, Any],
    field: str,
    message: str,
) -> None:
    payload = case_data(**overrides)
    if payload["recordNumber"]:
        cleanup(payload["recordNumber"])

    response = api.post("/api/cases", data=payload)

    assert response.status == 422
    assert response.json() == {"message": "Validation failed", "errors": {field: message}}


def test_duplicate_record_number_is_rejected(api: APIRequestContext, create_case: CaseFactory, case_data: CaseFactory) -> None:
    existing = create_case()

    response = api.post("/api/cases", data=case_data(recordNumber=existing["recordNumber"]))

    assert response.status == 409
    assert response.json()["errors"] == {"recordNumber": "Record number already exists"}


def test_open_case_cannot_be_closed_directly(api: APIRequestContext, create_case: CaseFactory) -> None:
    created = create_case()

    response = api.patch(f"/api/cases/{created['id']}", data={"status": "Closed"})

    assert response.status == 422
    assert response.json()["errors"] == {"status": "A case must be validated before it can be closed"}
    assert api.get(f"/api/cases/{created['id']}").json()["status"] == "Open"


def test_case_moves_through_the_full_workflow(api: APIRequestContext, create_case: CaseFactory) -> None:
    created = create_case()
    url = f"/api/cases/{created['id']}"

    assert api.patch(url, data={"status": "Validated"}).json()["status"] == "Validated"
    assert api.patch(url, data={"status": "Closed"}).json()["status"] == "Closed"

    reopened = api.patch(url, data={"status": "Open"})
    assert reopened.status == 422
    assert reopened.json()["errors"] == {"status": "A closed case cannot be reopened"}


def test_deleted_case_can_no_longer_be_read(api: APIRequestContext, create_case: CaseFactory) -> None:
    created = create_case()
    url = f"/api/cases/{created['id']}"

    assert api.delete(url).status == 204
    assert api.get(url).status == 404
