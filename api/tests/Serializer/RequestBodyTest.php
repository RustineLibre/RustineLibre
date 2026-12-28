<?php

declare(strict_types=1);

namespace App\Tests\Serializer;

use App\Repository\BikeTypeRepository;
use App\Tests\AbstractTestCase;
use Hautelook\AliceBundle\PhpUnit\RefreshDatabaseTrait;
use Symfony\Component\HttpFoundation\Response;

class RequestBodyTest extends AbstractTestCase
{
    use RefreshDatabaseTrait;

    /**
     * @dataProvider provideNonObjectBodies
     */
    public function testNonObjectBodyIsRejected(string $body, string $contentType): void
    {
        $this->createClientAuthAsUser()->request('POST', '/bikes', [
            'headers' => ['Content-Type' => $contentType],
            'body' => $body,
        ]);

        $this->assertResponseStatusCodeSame(Response::HTTP_BAD_REQUEST);
        $this->assertJsonContains(['hydra:description' => 'The request body must be an object.']);
    }

    public static function provideNonObjectBodies(): iterable
    {
        foreach (['application/json', 'application/ld+json', 'application/merge-patch+json'] as $contentType) {
            yield $contentType.' string' => ['"foo"', $contentType];
            yield $contentType.' padded string' => [" \n\"foo\" ", $contentType];
            yield $contentType.' escaped string' => ['"\u0066oo"', $contentType];
            yield $contentType.' number' => ['1', $contentType];
            yield $contentType.' boolean' => ['true', $contentType];
            yield $contentType.' null' => ['null', $contentType];
        }
    }

    public function testNonObjectBodyIsRejectedWithAnInputClass(): void
    {
        static::createClient()->request('POST', '/create_user_and_repairer', [
            'headers' => ['Content-Type' => 'application/json'],
            'body' => '"foo"',
        ]);

        $this->assertResponseStatusCodeSame(Response::HTTP_BAD_REQUEST);
    }

    public function testRelationsAreStillWrittenAsIris(): void
    {
        $client = $this->createClientAuthAsUser();
        $bikeTypeIri = sprintf('/bike_types/%d', static::getContainer()->get(BikeTypeRepository::class)->findOneBy([])->id);

        $client->request('POST', '/bikes', [
            'headers' => ['Content-Type' => 'application/json'],
            'json' => ['name' => 'My bike', 'bikeType' => $bikeTypeIri],
        ]);

        $this->assertResponseStatusCodeSame(Response::HTTP_CREATED);
        $this->assertJsonContains(['name' => 'My bike', 'bikeType' => ['@id' => $bikeTypeIri]]);
    }
}
