import pytest


@pytest.mark.asyncio
async def test_ready_endpoint_postgres_and_redis_up(client):
    resp = await client.get("/ready")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["status"] == "ready"
    assert data["postgres"] == "up"
    assert data["redis"] == "up"
