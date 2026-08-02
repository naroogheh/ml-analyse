<?php

namespace Tests\Feature;

use Tests\TestCase;

class AnalyzerPageTest extends TestCase
{
    public function test_home_page_loads(): void
    {
        $response = $this->get('/');

        $response->assertOk();
        $response->assertSee('ML Analyzer', false);
        $response->assertSee('csrf-token', false);
    }

    public function test_columns_requires_file(): void
    {
        $response = $this->post('/api/columns');

        $response->assertStatus(422);
        $response->assertJsonStructure(['error']);
    }

    public function test_analyze_run_requires_job_and_model(): void
    {
        $response = $this->post('/api/analyze/run');

        $response->assertStatus(422);
        $response->assertJsonStructure(['error']);
    }
}
